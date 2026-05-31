"use client";

import { useState } from "react";

interface Slot {
  date: string;
  timeSlot: string;
}

interface AppointmentSchedulerProps {
  availableSlots: Slot[];
  issueDescription: string;
  clientId: string;
}

export function AppointmentScheduler(props: AppointmentSchedulerProps) {
  const [selectedSlot, setSelectedSlot] = useState<Slot | null>(null);
  const [booked, setBooked] = useState(false);

  function handleBook() {
    if (!selectedSlot) return;
    setBooked(true);
  }

  if (booked && selectedSlot) {
    return (
      <div className="bg-green-50 border border-green-200 rounded-lg p-4 text-center">
        <p className="text-green-800 font-medium">Appointment Booked!</p>
        <p className="text-green-600 text-sm mt-1">
          {selectedSlot.date} at {selectedSlot.timeSlot}
        </p>
        <p className="text-green-500 text-xs mt-1">{props.issueDescription}</p>
      </div>
    );
  }

  return (
    <div className="bg-white border rounded-lg p-4 space-y-3">
      <h3 className="font-semibold text-gray-900">Schedule Technician Visit</h3>
      <p className="text-sm text-gray-600">{props.issueDescription}</p>

      {props.availableSlots.length === 0 ? (
        <p className="text-sm text-gray-500 text-center py-2">
          No slots available. Try a different date.
        </p>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          {props.availableSlots.map((slot) => (
            <button
              key={`${slot.date}-${slot.timeSlot}`}
              onClick={() => setSelectedSlot(slot)}
              className={`px-3 py-2 border rounded-lg text-sm transition-colors ${
                selectedSlot?.timeSlot === slot.timeSlot
                  ? "border-blue-500 bg-blue-50 text-blue-700"
                  : "hover:bg-gray-50"
              }`}
            >
              <p className="font-medium">{slot.timeSlot}</p>
              <p className="text-xs text-gray-500">{slot.date}</p>
            </button>
          ))}
        </div>
      )}

      <button
        onClick={handleBook}
        disabled={!selectedSlot}
        className="w-full py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
      >
        Book Appointment
      </button>
    </div>
  );
}
