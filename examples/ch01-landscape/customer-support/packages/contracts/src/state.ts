import { z } from "zod";
import { MessageSchema } from "./message.js";

export const DomainEnum = z.enum(["hardware", "billing", "scheduling", "faq"]);
export type Domain = z.infer<typeof DomainEnum>;

export const StepEnum = z.enum([
  "triage",
  "hardware_diag",
  "billing_check",
  "scheduling",
  "faq_lookup",
  "resolved",
]);

export const StateSchema = z.object({
  currentStep: StepEnum,
  domain: DomainEnum.nullable(),
  clientId: z.string(),
  messages: z.array(MessageSchema),
  confidence: z.number().min(0).max(1),
});

export type State = z.infer<typeof StateSchema>;

export const TriageResultSchema = z.object({
  domain: DomainEnum,
  confidence: z.number().min(0).max(1),
  summary: z.string(),
});

export type TriageResult = z.infer<typeof TriageResultSchema>;
