/**
 * Supervisor Graph — LangGraph.js StateGraph that triages and routes
 * customer messages to domain workers.
 */
import { StateGraph, MemorySaver, Annotation } from "@langchain/langgraph";
import { randomUUID } from "crypto";
import type { Domain } from "@customer-support/contracts";
import type { LlmGateway, McpToolCaller, EventEmitter, WorkerContext } from "../types.js";
import type { LanguageModelV4 } from "@ai-sdk/provider";
import { triageMessage } from "./triage.js";
import { runHardwareWorkflow } from "../workers/hardware.workflow.js";
import { runBillingWorkflow } from "../workers/billing.workflow.js";
import { runSchedulingWorkflow } from "../workers/scheduling.workflow.js";
import { runFaqWorkflow } from "../workers/faq.workflow.js";

// LangGraph state annotation
const SupervisorState = Annotation.Root({
  currentStep: Annotation<string>({ reducer: (_, b) => b, default: () => "triage" }),
  domain: Annotation<Domain | null>({ reducer: (_, b) => b, default: () => null }),
  clientId: Annotation<string>({ reducer: (_, b) => b, default: () => "" }),
  userMessage: Annotation<string>({ reducer: (_, b) => b, default: () => "" }),
  result: Annotation<Record<string, unknown> | null>({
    reducer: (_, b) => b,
    default: () => null,
  }),
});

type SupervisorStateType = typeof SupervisorState.State;

export interface SupervisorDeps {
  llm: LlmGateway;
  model: LanguageModelV4;
  mcpTool: McpToolCaller;
  emit: EventEmitter;
}

export function buildSupervisorGraph(deps: SupervisorDeps) {
  const { llm, model, mcpTool, emit } = deps;

  /**
   * Factory for the four near-identical domain worker nodes: announce the
   * agent/step, run the domain workflow inside an error boundary, and always
   * settle the graph in the "resolved" step.
   */
  const workerNode =
    (
      agentName: string,
      step: string,
      runWorkflow: (ctx: WorkerContext) => Promise<Record<string, unknown>>
    ) =>
    async (state: SupervisorStateType) => {
      emit({
        type: "AGENT_STATE_MESSAGE",
        data: { agentName, currentStep: step },
      });
      try {
        const result = await runWorkflow({
          clientId: state.clientId,
          message: state.userMessage,
          llm,
          model,
          mcpTool,
          emit,
        });
        return { result, currentStep: "resolved" };
      } catch (err) {
        emitWorkerError(emit, agentName, err);
        return { result: { status: "error", error: String(err) }, currentStep: "resolved" };
      }
    };

  const graph = new StateGraph(SupervisorState)
    // --- Triage Node ---
    .addNode("triage", async (state) => {
      const msgId = randomUUID();
      emit({
        type: "AGENT_STATE_MESSAGE",
        data: { agentName: "Supervisor", currentStep: "triage" },
      });
      emit({
        type: "TEXT_MESSAGE_START",
        data: { messageId: msgId, role: "assistant", agentName: "Supervisor" },
      });

      const triage = await triageMessage(state.userMessage, llm, model);

      const ackText = `I'll connect you to our ${capitalize(triage.domain)} specialist...`;
      emit({ type: "TEXT_MESSAGE_CONTENT", data: { messageId: msgId, content: ackText } });
      emit({ type: "TEXT_MESSAGE_END", data: { messageId: msgId } });

      return {
        domain: triage.domain,
        currentStep: `${triage.domain}_worker`,
      };
    })

    // --- Domain Worker Nodes (built from a shared factory) ---
    .addNode("hardware_worker", workerNode("Hardware Specialist", "hardware_diag", runHardwareWorkflow))
    .addNode("billing_worker", workerNode("Billing Specialist", "billing_check", runBillingWorkflow))
    .addNode("scheduling_worker", workerNode("Scheduling Specialist", "scheduling", runSchedulingWorkflow))
    .addNode("faq_worker", workerNode("FAQ Specialist", "faq_lookup", runFaqWorkflow))

    // --- Edges ---
    .addEdge("__start__", "triage")
    .addConditionalEdges("triage", (state) => {
      switch (state.domain) {
        case "hardware":
          return "hardware_worker";
        case "billing":
          return "billing_worker";
        case "scheduling":
          return "scheduling_worker";
        case "faq":
          return "faq_worker";
        default:
          return "faq_worker";
      }
    })
    .addEdge("hardware_worker", "__end__")
    .addEdge("billing_worker", "__end__")
    .addEdge("scheduling_worker", "__end__")
    .addEdge("faq_worker", "__end__");

  const checkpointer = new MemorySaver();
  return graph.compile({ checkpointer });
}

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function emitWorkerError(emit: EventEmitter, agentName: string, err: unknown): void {
  const msgId = randomUUID();
  const errorText = `I encountered an issue: ${err instanceof Error ? err.message : "Unknown error"}. Please try again or contact support.`;
  emit({ type: "TEXT_MESSAGE_START", data: { messageId: msgId, role: "assistant", agentName } });
  emit({ type: "TEXT_MESSAGE_CONTENT", data: { messageId: msgId, content: errorText } });
  emit({ type: "TEXT_MESSAGE_END", data: { messageId: msgId } });
}
