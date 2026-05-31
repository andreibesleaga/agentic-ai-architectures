"use client";

interface AgentIndicatorProps {
  agentName: string | null;
  currentStep: string | null;
}

const AGENT_COLORS: Record<string, string> = {
  Supervisor: "bg-purple-100 text-purple-800",
  "Hardware Specialist": "bg-orange-100 text-orange-800",
  "Billing Specialist": "bg-green-100 text-green-800",
  "Scheduling Specialist": "bg-blue-100 text-blue-800",
  "FAQ Specialist": "bg-gray-100 text-gray-800",
};

export function AgentIndicator({ agentName, currentStep }: AgentIndicatorProps) {
  if (!agentName) return null;

  const colorClass = AGENT_COLORS[agentName] ?? "bg-gray-100 text-gray-800";

  return (
    <div className={`inline-flex items-center gap-2 px-3 py-1 rounded-full text-sm font-medium ${colorClass}`}>
      <span className="w-2 h-2 rounded-full bg-current animate-pulse" />
      <span>{agentName}</span>
      {currentStep && (
        <span className="text-xs opacity-70">({currentStep})</span>
      )}
    </div>
  );
}
