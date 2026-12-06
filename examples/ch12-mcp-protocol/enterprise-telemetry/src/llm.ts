// OpenRouter helper. Returns an LLM-generated one-sentence telemetry summary
// when OPENROUTER_API_KEY is set; otherwise returns a deterministic template
// so the example runs offline. All errors fall back to the template — the MCP
// tool must never throw because of a flaky network call.

export interface TelemetryFacts {
  customerId: string;
  plan: string;
  activeSeats: number;
  lastSeenAt: string;
  billing?: { mrr: number; currency: string };
}

export function templateSummary(t: TelemetryFacts): string {
  return `Customer ${t.customerId} is on the ${t.plan} plan with ${t.activeSeats} active seats.`;
}

export async function summarizeTelemetry(t: TelemetryFacts): Promise<string> {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) return templateSummary(t);

  const model = process.env.OPENROUTER_MODEL ?? "~anthropic/claude-haiku-latest";
  const prompt =
    `Write one short factual sentence summarising this customer's telemetry. ` +
    `Customer ID: ${t.customerId}. Plan: ${t.plan}. Active seats: ${t.activeSeats}. ` +
    `Last seen: ${t.lastSeenAt}.` +
    (t.billing ? ` Billing: ${t.billing.mrr} ${t.billing.currency} MRR.` : "") +
    ` No preamble, no quotes.`;

  try {
    const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: [{ role: "user", content: prompt }],
        max_tokens: 80,
      }),
    });
    if (!res.ok) return templateSummary(t);
    const body = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
    const text = body.choices?.[0]?.message?.content?.trim();
    return text && text.length > 0 ? text : templateSummary(t);
  } catch {
    return templateSummary(t);
  }
}
