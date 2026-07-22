/**
 * Appointment entity — slot logic and validation.
 */

export const TIME_SLOTS = [
  "09:00-11:00",
  "11:00-13:00",
  "14:00-16:00",
  "16:00-18:00",
] as const;

export type TimeSlotValue = (typeof TIME_SLOTS)[number];

export interface AppointmentRecord {
  id: number;
  customerId: number;
  productId: number;
  issueDescription?: string;
  scheduledDate: string;
  timeSlot: TimeSlotValue;
  status: "scheduled" | "completed" | "cancelled";
  createdAt: string;
}

export function isValidTimeSlot(slot: string): slot is TimeSlotValue {
  return (TIME_SLOTS as readonly string[]).includes(slot);
}

export function isDateInFuture(dateStr: string, now: Date = new Date()): boolean {
  const date = new Date(dateStr);
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  return date >= today;
}

export function getAvailableSlots(
  bookedSlots: string[],
  date: string,
  now: Date = new Date()
): TimeSlotValue[] {
  if (!isDateInFuture(date, now)) return [];
  return TIME_SLOTS.filter((slot) => !bookedSlots.includes(slot));
}
