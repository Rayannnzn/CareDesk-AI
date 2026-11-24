import { FakeCalendarProvider, FakeSmsProvider } from "./fake";
import type { CalendarProvider, SmsProvider } from "./types";

// One instance per process, so tests can inspect what the code under test "sent".
export const fakeCalendar = new FakeCalendarProvider();
export const fakeSms = new FakeSmsProvider();

/** The calendar in use. The real Google Calendar provider is wired in here (milestone 7). */
export function getCalendarProvider(): CalendarProvider {
  return fakeCalendar;
}

/** The SMS sender in use. The real AWS provider is wired in here (milestone 8). */
export function getSmsProvider(): SmsProvider {
  return fakeSms;
}
