"use client";

import { useState, useTransition } from "react";

import { FieldError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { getDaySlots } from "@/server/appointments/actions";

import { FormField } from "../../_components/form-field";

type Slot = { startsAt: string; label: string };

/**
 * Picks a day, then one of that day's free slots. The slots come from the server, which
 * applies opening hours, booking rules and everything already in the calendar. The chosen
 * slot is submitted as the `startsAt` form field.
 */
export function SlotPicker({
  clinicId,
  serviceId,
  today,
  ignoreAppointmentId,
  error,
}: {
  clinicId: string;
  /** Empty until a service is chosen. */
  serviceId: string;
  /** The clinic's current day, `YYYY-MM-DD`. Earlier days cannot be picked. */
  today: string;
  /** When moving an appointment, its own current time does not count as taken. */
  ignoreAppointmentId?: string;
  error?: string;
}) {
  const [day, setDay] = useState("");
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [message, setMessage] = useState<string>();
  const [loadedFor, setLoadedFor] = useState("");
  const [pending, startTransition] = useTransition();

  function load(nextDay: string) {
    setDay(nextDay);
    setSlots(null);
    setMessage(undefined);
    if (!nextDay || !serviceId) return;
    startTransition(async () => {
      const result = await getDaySlots(clinicId, serviceId, nextDay, ignoreAppointmentId);
      setLoadedFor(`${serviceId}:${nextDay}`);
      if (result.ok) setSlots(result.slots);
      else setMessage(result.message);
    });
  }

  // Slots loaded for another service are out of date: the day must be picked again.
  const current = loadedFor === `${serviceId}:${day}`;

  return (
    <div className="flex flex-col gap-4">
      <FormField label="Day" htmlFor="slot-day" description={serviceId ? undefined : "Choose a service first."}>
        <Input
          id="slot-day"
          type="date"
          min={today}
          value={day}
          disabled={!serviceId}
          onChange={(event) => load(event.target.value)}
        />
      </FormField>

      {day && serviceId && (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-sm font-medium">Time</legend>
          {pending && <p className="text-muted-foreground text-sm">Checking availability…</p>}
          {!pending && message && <FieldError>{message}</FieldError>}
          {!pending && current && slots?.length === 0 && (
            <p className="text-muted-foreground text-sm">No free slots on this day.</p>
          )}
          {!pending && !current && !message && (
            <button type="button" className="w-fit text-sm font-medium underline" onClick={() => load(day)}>
              Show times for this service
            </button>
          )}
          {!pending && current && slots && slots.length > 0 && (
            <div className="grid max-h-48 grid-cols-3 gap-2 overflow-y-auto sm:grid-cols-4">
              {slots.map((slot) => (
                <label key={slot.startsAt} className="cursor-pointer">
                  <input type="radio" name="startsAt" value={slot.startsAt} className="peer sr-only" />
                  <span className="hover:bg-muted peer-checked:bg-primary peer-checked:text-primary-foreground peer-focus-visible:ring-ring/50 block rounded-md border px-2 py-1.5 text-center text-sm tabular-nums peer-focus-visible:ring-3">
                    {slot.label}
                  </span>
                </label>
              ))}
            </div>
          )}
          {error && <FieldError>{error}</FieldError>}
        </fieldset>
      )}
    </div>
  );
}
