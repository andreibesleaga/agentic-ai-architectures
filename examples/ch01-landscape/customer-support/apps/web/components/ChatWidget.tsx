"use client";

import { useState, useRef, useEffect } from "react";
import { AgentIndicator } from "./AgentIndicator";
import { ReplacementShippingForm } from "./widgets/ReplacementShippingForm";
import { RefundApprovalCard } from "./widgets/RefundApprovalCard";
import { AppointmentScheduler } from "./widgets/AppointmentScheduler";
import { WarrantyStatusCard } from "./widgets/WarrantyStatusCard";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  agentName?: string;
  widget?: { widget: string; props: Record<string, unknown> };
}

const CLIENT_ID = "CLT-001"; // Demo: Alice Johnson

export function ChatWidget() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [activeAgent, setActiveAgent] = useState<string | null>(null);
  const [activeStep, setActiveStep] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!input.trim() || isLoading) return;

    const userMessage: ChatMessage = {
      id: crypto.randomUUID(),
      role: "user",
      content: input,
    };
    setMessages((prev) => [...prev, userMessage]);
    setInput("");
    setIsLoading(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: input, clientId: CLIENT_ID }),
      });

      const reader = res.body?.getReader();
      if (!reader) return;

      const decoder = new TextDecoder();
      let currentMsgId: string | null = null;
      let currentAgentName = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value, { stream: true });
        const lines = chunk.split("\n");

        for (const line of lines) {
          if (!line.startsWith("data: ")) continue;
          try {
            const event = JSON.parse(line.slice(6));
            switch (event.type) {
              case "AGENT_STATE_MESSAGE":
                setActiveAgent(event.data.agentName);
                setActiveStep(event.data.currentStep);
                break;

              case "TEXT_MESSAGE_START":
                currentMsgId = event.data.messageId;
                currentAgentName = event.data.agentName ?? "";
                setMessages((prev) => [
                  ...prev,
                  {
                    id: currentMsgId!,
                    role: "assistant",
                    content: "",
                    agentName: currentAgentName,
                  },
                ]);
                break;

              case "TEXT_MESSAGE_CONTENT":
                if (currentMsgId) {
                  setMessages((prev) =>
                    prev.map((m) =>
                      m.id === currentMsgId
                        ? { ...m, content: m.content + event.data.content }
                        : m
                    )
                  );
                }
                break;

              case "TEXT_MESSAGE_END":
                currentMsgId = null;
                break;

              case "TOOL_CALL_ARGS": {
                const parsed = JSON.parse(event.data.args);
                if (parsed.widget) {
                  setMessages((prev) => [
                    ...prev,
                    {
                      id: event.data.toolCallId,
                      role: "assistant",
                      content: "",
                      widget: parsed,
                    },
                  ]);
                }
                break;
              }

              case "RUN_FINISHED":
                setActiveAgent(null);
                setActiveStep(null);
                break;
            }
          } catch {
            // Skip malformed events
          }
        }
      }
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          role: "assistant",
          content: `Connection error: ${err instanceof Error ? err.message : "Unknown"}`,
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  }

  function renderWidget(widget: { widget: string; props: Record<string, unknown> }) {
    switch (widget.widget) {
      case "ReplacementShippingForm":
        return <ReplacementShippingForm {...(widget.props as any)} />;
      case "RefundApprovalCard":
        return <RefundApprovalCard {...(widget.props as any)} />;
      case "AppointmentScheduler":
        return <AppointmentScheduler {...(widget.props as any)} />;
      case "WarrantyStatusCard":
        return <WarrantyStatusCard {...(widget.props as any)} />;
      default:
        return null;
    }
  }

  return (
    <div className="bg-white rounded-xl shadow-lg border overflow-hidden">
      {/* Header */}
      <div className="bg-blue-600 text-white px-6 py-4 flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold">Customer Support</h2>
          <p className="text-blue-200 text-sm">Client: {CLIENT_ID}</p>
        </div>
        <AgentIndicator agentName={activeAgent} currentStep={activeStep} />
      </div>

      {/* Messages */}
      <div className="h-[500px] overflow-y-auto p-4 space-y-4">
        {messages.length === 0 && (
          <div className="text-center text-gray-400 mt-20">
            <p className="text-lg">How can we help you today?</p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              {[
                "My laptop screen is cracked",
                "I want a refund for my last order",
                "I need a technician visit",
                "What's my warranty status?",
              ].map((suggestion) => (
                <button
                  key={suggestion}
                  onClick={() => setInput(suggestion)}
                  className="px-3 py-1.5 bg-gray-100 rounded-full text-sm text-gray-600 hover:bg-gray-200 transition-colors"
                >
                  {suggestion}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
          >
            <div
              className={`max-w-[80%] ${
                msg.role === "user"
                  ? "bg-blue-600 text-white rounded-2xl rounded-br-md px-4 py-2"
                  : "bg-gray-100 rounded-2xl rounded-bl-md px-4 py-2"
              }`}
            >
              {msg.agentName && (
                <p className="text-xs font-medium opacity-70 mb-1">{msg.agentName}</p>
              )}
              {msg.content && <p className="whitespace-pre-wrap">{msg.content}</p>}
              {msg.widget && <div className="mt-2">{renderWidget(msg.widget)}</div>}
            </div>
          </div>
        ))}

        {isLoading && !messages.some((m) => m.role === "assistant" && !m.content && !m.widget) && (
          <div className="flex justify-start">
            <div className="bg-gray-100 rounded-2xl px-4 py-2">
              <div className="flex gap-1">
                <span className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" />
                <span className="w-2 h-2 bg-gray-400 rounded-full animate-bounce [animation-delay:0.1s]" />
                <span className="w-2 h-2 bg-gray-400 rounded-full animate-bounce [animation-delay:0.2s]" />
              </div>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Input */}
      <form onSubmit={handleSubmit} className="border-t p-4 flex gap-2">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Describe your issue..."
          className="flex-1 px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
          disabled={isLoading}
        />
        <button
          type="submit"
          disabled={isLoading || !input.trim()}
          className="px-6 py-2 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        >
          Send
        </button>
      </form>
    </div>
  );
}
