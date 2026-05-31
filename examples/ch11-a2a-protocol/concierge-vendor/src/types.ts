// The four A2A v1.0 primitives, hand-typed for the standard-library port.
// These mirror §11.3 (Card / Task / Message / Artifact) and §11.5 (Unified Parts).

export type TextPart = { kind: "text"; text: string };
export type DataPart = { kind: "data"; data: Record<string, unknown> };
export type Part = TextPart | DataPart;

export interface Skill {
  id: string;
  name: string;
  description: string;
  tags: string[];
  inputModes: string[];
  outputModes: string[];
}

export interface AgentInterface {
  url: string;
  transport: "JSONRPC" | "REST" | "GRPC";
}

export interface AgentCard {
  name: string;
  description: string;
  protocolVersion: string;
  url: string;
  capabilities: { streaming: boolean; pushNotifications: boolean };
  skills: Skill[];
  additionalInterfaces: AgentInterface[];
}

export interface Message {
  messageId: string;
  role: "user" | "agent";
  parts: Part[];
}

export interface Artifact {
  name: string;
  parts: Part[];
}

export type TaskState = "pending" | "working" | "completed" | "canceled" | "failed";

export interface TaskStatus {
  state: TaskState;
}

export interface Task {
  id: string;
  status: TaskStatus;
  artifact?: Artifact;
}

// SSE event envelope the Vendor streams to the Concierge.
export type StreamEvent =
  | { kind: "status-update"; taskId: string; status: TaskStatus }
  | { kind: "artifact-update"; taskId: string; artifact: Artifact };

// JSON-RPC 2.0 shapes for message/send and message/stream.
export interface JsonRpcRequest {
  jsonrpc: "2.0";
  id: string | number;
  method: "message/send" | "message/stream";
  params: { message: Message };
}

export interface JsonRpcResponse {
  jsonrpc: "2.0";
  id: string | number;
  result?: Task;
  error?: { code: number; message: string };
}
