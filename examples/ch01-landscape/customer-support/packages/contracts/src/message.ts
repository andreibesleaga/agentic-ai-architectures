import { z } from "zod";

export const MessageSchema = z.object({
  role: z.enum(["user", "assistant", "system"]),
  content: z.string(),
  agentName: z.string().optional(),
  timestamp: z.string().datetime().optional(),
});

export type Message = z.infer<typeof MessageSchema>;
