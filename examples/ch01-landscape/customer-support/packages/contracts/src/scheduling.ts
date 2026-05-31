import { z } from "zod";

export const TimeSlotSchema = z.object({
  date: z.string(),
  timeSlot: z.string(),
});

export const AppointmentProposalSchema = z.object({
  availableSlots: z.array(TimeSlotSchema),
  issueDescription: z.string(),
});

export type TimeSlot = z.infer<typeof TimeSlotSchema>;
export type AppointmentProposal = z.infer<typeof AppointmentProposalSchema>;
