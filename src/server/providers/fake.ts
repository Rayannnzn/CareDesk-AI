import type { CalendarEvent, CalendarEventChange, CalendarProvider, Interval, SmsProvider } from "./types";

/**
 * In-memory stand-ins used in development and tests, until the real Google Calendar and
 * SMS providers are configured. Nothing leaves the machine.
 */
export class FakeCalendarProvider implements CalendarProvider {
  /** calendarId -> eventId -> event */
  readonly events = new Map<string, Map<string, CalendarEvent>>();
  /** Busy times a test can add, as if the clinic had its own events. */
  readonly externalBusy = new Map<string, Interval[]>();
  /** Set to make every call fail, to exercise retries and outages. */
  failWith: Error | null = null;
  /** Every change to an event, in order. A sync token is a position in this list. */
  private readonly changeLog = new Map<string, CalendarEventChange[]>();

  private log(calendarId: string, change: CalendarEventChange) {
    this.changeLog.set(calendarId, [...(this.changeLog.get(calendarId) ?? []), change]);
  }

  private check() {
    if (this.failWith) throw this.failWith;
  }

  async getExternalBusy(calendarId: string, from: Date, to: Date): Promise<Interval[]> {
    this.check();
    return (this.externalBusy.get(calendarId) ?? []).filter((busy) => busy.start < to && busy.end > from);
  }

  async upsertEvent(calendarId: string, event: CalendarEvent): Promise<void> {
    this.check();
    const calendar = this.events.get(calendarId) ?? new Map<string, CalendarEvent>();
    calendar.set(event.id, event);
    this.events.set(calendarId, calendar);
    this.log(calendarId, { eventId: event.id, deleted: false, start: event.start, end: event.end });
  }

  async deleteEvent(calendarId: string, eventId: string): Promise<void> {
    this.check();
    if (this.events.get(calendarId)?.delete(eventId)) this.log(calendarId, { eventId, deleted: true });
  }

  async listPlatformEventChanges(calendarId: string, syncToken: string | null) {
    this.check();
    const log = this.changeLog.get(calendarId) ?? [];
    return { changes: log.slice(Number(syncToken ?? 0)), nextSyncToken: String(log.length) };
  }

  /** Test helper: clinic staff drag an event to a new time in their calendar. */
  staffMoves(calendarId: string, eventId: string, start: Date, end: Date) {
    const event = this.events.get(calendarId)?.get(eventId);
    if (!event) throw new Error("No such event in the fake calendar");
    this.events.get(calendarId)?.set(eventId, { ...event, start, end });
    this.log(calendarId, { eventId, deleted: false, start, end });
  }

  /** Test helper: clinic staff delete an event in their calendar. */
  staffDeletes(calendarId: string, eventId: string) {
    this.events.get(calendarId)?.delete(eventId);
    this.log(calendarId, { eventId, deleted: true });
  }

  reset() {
    this.events.clear();
    this.externalBusy.clear();
    this.changeLog.clear();
    this.failWith = null;
  }
}

export class FakeSmsProvider implements SmsProvider {
  readonly sent: Array<{ to: string; body: string }> = [];
  failWith: Error | null = null;

  async send(to: string, body: string): Promise<{ messageId: string }> {
    if (this.failWith) throw this.failWith;
    this.sent.push({ to, body });
    // Logs that a message was "sent", never the number or the text.
    console.info(`[fake-sms] message ${this.sent.length} recorded (${body.length} characters)`);
    return { messageId: `fake-${this.sent.length}` };
  }

  reset() {
    this.sent.length = 0;
    this.failWith = null;
  }
}
