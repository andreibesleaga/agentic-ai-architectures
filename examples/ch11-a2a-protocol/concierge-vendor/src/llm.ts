// OpenRouter helper. Returns an LLM-generated one-sentence inventory summary
// when OPENROUTER_API_KEY is set; otherwise returns a deterministic template
// so the example runs offline.

export interface InventoryFacts {
  productId: string;
  inStock: number;
  leadTimeDays: number;
}

export function templateSummary({ productId, inStock, leadTimeDays }: InventoryFacts): string {
  return `Stock for ${productId}: ${inStock} units, ${leadTimeDays}-day lead time.`;
}

export async function summarizeInventory(facts: InventoryFacts): Promise<string> {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) return templateSummary(facts);

  const model = process.env.OPENROUTER_MODEL ?? "~anthropic/claude-haiku-latest";
  const prompt =
    `Write one short sentence reporting inventory for product ${facts.productId}: ` +
    `${facts.inStock} units in stock, ${facts.leadTimeDays}-day lead time. ` +
    `Tone: matter-of-fact supply-chain agent. No preamble, no quotes.`;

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
        max_tokens: 60,
      }),
    });
    if (!res.ok) return templateSummary(facts);
    const body = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
    const text = body.choices?.[0]?.message?.content?.trim();
    return text && text.length > 0 ? text : templateSummary(facts);
  } catch {
    return templateSummary(facts);
  }
}
