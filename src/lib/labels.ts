import type {
  AppointmentStatus,
  CallOutcome,
  CallStatus,
  LeadSource,
  LeadStatus,
  TaskSource,
  TaskStatus,
} from "@/generated/prisma/enums";

/** Display names for stored status values. Safe to import from client components. */

export const LEAD_STATUS_LABELS: Record<LeadStatus, string> = {
  NEW: "New",
  CONTACTED: "Contacted",
  QUALIFIED: "Qualified",
  APPOINTMENT_BOOKED: "Appointment booked",
  CONVERTED: "Converted",
  LOST: "Lost",
};

export const LEAD_SOURCE_LABELS: Record<LeadSource, string> = {
  INBOUND_CALL: "Inbound call",
  MANUAL: "Manual entry",
};

export const CALL_STATUS_LABELS: Record<CallStatus, string> = {
  INITIATED: "Initiated",
  RINGING: "Ringing",
  IN_PROGRESS: "In progress",
  COMPLETED: "Completed",
  FAILED: "Failed",
  ABANDONED: "Abandoned",
  TRANSFERRED: "Transferred",
};

export const CALL_OUTCOME_LABELS: Record<CallOutcome, string> = {
  LEAD_CAPTURED: "Lead captured",
  APPOINTMENT_BOOKED: "Appointment booked",
  APPOINTMENT_RESCHEDULED: "Appointment rescheduled",
  APPOINTMENT_CANCELLED: "Appointment cancelled",
  INQUIRY_RESOLVED: "Inquiry resolved",
  HUMAN_HANDOFF_REQUIRED: "Human handoff required",
  FOLLOW_UP_REQUIRED: "Follow-up required",
};

export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  PENDING: "Pending",
  IN_PROGRESS: "In progress",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
};

export const TASK_SOURCE_LABELS: Record<TaskSource, string> = {
  MANUAL: "Manual",
  MISSED_CALL: "Missed call",
  UNRESOLVED_INQUIRY: "Unresolved inquiry",
  LEAD_FOLLOW_UP: "Lead follow-up",
  BOOKING_FAILED: "Booking failed",
  AI_ESCALATION: "AI escalation",
  EMERGENCY: "Emergency",
};

export const APPOINTMENT_STATUS_LABELS: Record<AppointmentStatus, string> = {
  PENDING: "Pending",
  CONFIRMED: "Confirmed",
  CANCELLED: "Cancelled",
  RESCHEDULED: "Rescheduled",
  COMPLETED: "Completed",
  NO_SHOW: "No show",
};

/** Turns a label map into `<select>` options, with an "all" entry first. */
export function toOptions<T extends string>(labels: Record<T, string>, allLabel: string) {
  return [
    { value: "", label: allLabel },
    ...Object.entries<string>(labels).map(([value, label]) => ({ value, label })),
  ];
}
