export interface Interval {
  start: Date;
  end: Date;
}

export interface CalendarEvent {
  /** Chosen by the platform and derived from the appointment, so writing it twice is safe. */
  id: string;
  summary: string;
  description: string;
  start: Date;
  end: Date;
  timeZone: string;
}

/** The clinic's calendar. The platform's database stays the source of truth for appointments. */
export interface CalendarProvider {
  /** Busy times from events the platform did not create (holidays, meetings, manual bookings). */
  getExternalBusy(calendarId: string, from: Date, to: Date): Promise<Interval[]>;
  /** Creates the event, or updates it if an event with this ID already exists. */
  upsertEvent(calendarId: string, event: CalendarEvent): Promise<void>;
  /** Removes the event. Succeeds if it is already gone. */
  deleteEvent(calendarId: string, eventId: string): Promise<void>;
  /**
   * What has happened to platform-created events since the last sync: moved or deleted,
   * by anyone. `syncToken` is the value returned by the previous call, or null the first
   * time. The platform's own writes show up here too, and the caller ignores them.
   */
  listPlatformEventChanges(
    calendarId: string,
    syncToken: string | null,
  ): Promise<{ changes: CalendarEventChange[]; nextSyncToken: string }>;
}

export type CalendarEventChange =
  | { eventId: string; deleted: true }
  | { eventId: string; deleted: false; start: Date; end: Date };

export interface SmsProvider {
  /** `to` is an E.164 number. Returns the provider's message ID. */
  send(to: string, body: string): Promise<{ messageId: string }>;
}
