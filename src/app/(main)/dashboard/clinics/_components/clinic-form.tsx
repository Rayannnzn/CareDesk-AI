"use client";

import { type FormEvent, useState, useTransition } from "react";

import { useRouter } from "next/navigation";

import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { FieldError, FieldGroup } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { saveClinic } from "@/server/clinics/actions";
import { type BusinessHours, WEEKDAYS, type Weekday } from "@/server/clinics/business-hours";
import { type FieldErrors, SLOT_INTERVALS, US_TIMEZONES } from "@/server/clinics/schema";

import { FormField } from "../../_components/form-field";

export interface ClinicFormData {
  id: string;
  name: string;
  address: string | null;
  phone: string | null;
  email: string | null;
  timezone: string;
  businessHours: BusinessHours;
  slotIntervalMinutes: number;
  minNoticeMinutes: number;
  maxAdvanceDays: number;
  cancellationNoticeMinutes: number;
  instructions: string | null;
  retellAgentId: string | null;
  retellPhoneNumber: string | null;
  transferNumber: string | null;
  fallbackNumber: string | null;
  emergencyScript: string | null;
  emergencyNumber: string | null;
  calendarId: string | null;
  reportRecipients: string[];
  active: boolean;
}

const DAY_LABELS: Record<Weekday, string> = {
  mon: "Monday",
  tue: "Tuesday",
  wed: "Wednesday",
  thu: "Thursday",
  fri: "Friday",
  sat: "Saturday",
  sun: "Sunday",
};

const WEEKDAY_HOURS = { open: "09:00", close: "17:00" };
const DEFAULT_HOURS: BusinessHours = {
  mon: WEEKDAY_HOURS,
  tue: WEEKDAY_HOURS,
  wed: WEEKDAY_HOURS,
  thu: WEEKDAY_HOURS,
  fri: WEEKDAY_HOURS,
  sat: null,
  sun: null,
};

/** Starting values for a new clinic. They match the database defaults. */
const NEW_CLINIC_DEFAULTS: Partial<Record<keyof ClinicFormData, number>> = {
  minNoticeMinutes: 60,
  maxAdvanceDays: 60,
  cancellationNoticeMinutes: 0,
};

function Section({ title, description, children }: { title: string; description: string; children: React.ReactNode }) {
  return (
    <Card>
      <CardHeader className="border-b">
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>
        <FieldGroup className="grid gap-4 md:grid-cols-2">{children}</FieldGroup>
      </CardContent>
    </Card>
  );
}

export function ClinicForm({ clinic }: { clinic: ClinicFormData | null }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [errors, setErrors] = useState<FieldErrors>({});
  const hours = clinic?.businessHours ?? DEFAULT_HOURS;
  const [openDays, setOpenDays] = useState<Record<Weekday, boolean>>(
    () => Object.fromEntries(WEEKDAYS.map((day) => [day, hours[day] !== null])) as Record<Weekday, boolean>,
  );

  // Submitted by hand instead of through the form's `action`, so the fields keep what was
  // typed when the server sends validation errors back.
  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    startTransition(async () => {
      const result = await saveClinic(clinic?.id ?? null, form);
      if (!result.ok) {
        setErrors(result.errors);
        toast.error("Check the highlighted fields.");
        return;
      }
      setErrors({});
      toast.success("Clinic saved.");
      if (clinic) router.refresh();
      else router.push(`/dashboard/clinics/${result.clinicId}`);
    });
  }

  function text(
    name: keyof ClinicFormData & string,
    label: string,
    options: { type?: string; description?: string; placeholder?: string } = {},
  ) {
    const value = clinic ? clinic[name] : NEW_CLINIC_DEFAULTS[name];
    return (
      <FormField label={label} htmlFor={name} description={options.description} error={errors[name]}>
        <Input
          id={name}
          name={name}
          type={options.type ?? "text"}
          placeholder={options.placeholder}
          defaultValue={typeof value === "string" || typeof value === "number" ? value : ""}
          aria-invalid={Boolean(errors[name])}
        />
      </FormField>
    );
  }

  function longText(name: "instructions" | "emergencyScript", label: string, description: string) {
    return (
      <FormField className="md:col-span-2" label={label} htmlFor={name} description={description} error={errors[name]}>
        <Textarea
          id={name}
          name={name}
          rows={4}
          defaultValue={clinic?.[name] ?? ""}
          aria-invalid={Boolean(errors[name])}
        />
      </FormField>
    );
  }

  return (
    <form noValidate onSubmit={onSubmit} className="flex flex-col gap-4">
      <Section title="Clinic details" description="How the clinic is identified to callers and to your team.">
        {text("name", "Clinic name")}
        <FormField label="Timezone" htmlFor="timezone" error={errors.timezone}>
          <NativeSelect id="timezone" name="timezone" defaultValue={clinic?.timezone ?? "America/New_York"}>
            {US_TIMEZONES.map((zone) => (
              <NativeSelectOption key={zone.value} value={zone.value}>
                {zone.label}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </FormField>
        {text("address", "Address")}
        {text("phone", "Phone", { type: "tel", placeholder: "(202) 555-0100" })}
        {text("email", "Email", { type: "email" })}
      </Section>

      <Card>
        <CardHeader className="border-b">
          <CardTitle>Opening hours</CardTitle>
          <CardDescription>
            In the clinic's own timezone. Appointments are only offered inside these hours.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {WEEKDAYS.map((day) => (
            <div key={day} className="flex flex-col gap-1">
              <div className="flex flex-wrap items-center gap-3">
                <label htmlFor={`hours-${day}`} className="flex w-36 items-center gap-2 text-sm font-medium">
                  <Switch
                    id={`hours-${day}`}
                    name={`hours.${day}.enabled`}
                    checked={openDays[day]}
                    onCheckedChange={(checked) => setOpenDays((current) => ({ ...current, [day]: checked }))}
                  />
                  {DAY_LABELS[day]}
                </label>
                {openDays[day] ? (
                  <div className="flex items-center gap-2">
                    <Input
                      className="w-32"
                      type="time"
                      name={`hours.${day}.open`}
                      aria-label={`${DAY_LABELS[day]} opening time`}
                      defaultValue={hours[day]?.open ?? WEEKDAY_HOURS.open}
                    />
                    <span className="text-muted-foreground text-sm">to</span>
                    <Input
                      className="w-32"
                      type="time"
                      name={`hours.${day}.close`}
                      aria-label={`${DAY_LABELS[day]} closing time`}
                      defaultValue={hours[day]?.close ?? WEEKDAY_HOURS.close}
                    />
                  </div>
                ) : (
                  <span className="text-muted-foreground text-sm">Closed</span>
                )}
              </div>
              {errors[`businessHours.${day}`] && <FieldError>{errors[`businessHours.${day}`]}</FieldError>}
            </div>
          ))}
        </CardContent>
      </Card>

      <Section title="Booking rules" description="Limits the AI and your team follow when booking or cancelling.">
        <FormField label="Slot length" htmlFor="slotIntervalMinutes" error={errors.slotIntervalMinutes}>
          <NativeSelect
            id="slotIntervalMinutes"
            name="slotIntervalMinutes"
            defaultValue={clinic?.slotIntervalMinutes ?? 30}
          >
            {SLOT_INTERVALS.map((interval) => (
              <NativeSelectOption key={interval} value={interval}>
                Every {interval} minutes
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </FormField>
        {text("maxAdvanceDays", "Book up to (days ahead)", { type: "number" })}
        {text("minNoticeMinutes", "Minimum notice to book (minutes)", { type: "number" })}
        {text("cancellationNoticeMinutes", "Minimum notice to cancel (minutes)", {
          type: "number",
          description: "0 lets callers cancel at any time.",
        })}
      </Section>

      <Section title="AI receptionist" description="Connects this clinic to its Retell agent and phone number.">
        {text("retellAgentId", "Retell agent ID")}
        {text("retellPhoneNumber", "Retell phone number", { type: "tel" })}
        {longText(
          "instructions",
          "Clinic instructions",
          "Facts the AI should know, such as parking, insurance accepted, or what to bring.",
        )}
      </Section>

      <Section
        title="Handoff and emergencies"
        description="Where calls go when the AI hands over, and what it says in an emergency."
      >
        {text("transferNumber", "Transfer number", {
          type: "tel",
          description: "The clinic line the AI transfers calls to.",
        })}
        {text("fallbackNumber", "Fallback number", {
          type: "tel",
          description: "Used if the transfer number does not answer.",
        })}
        {text("emergencyNumber", "Emergency contact number", { type: "tel" })}
        {longText(
          "emergencyScript",
          "Emergency script",
          "Read word for word when a caller describes an emergency. It must tell urgent callers to call 911.",
        )}
      </Section>

      <Section
        title="Calendar and reports"
        description="Where bookings are written and who receives this clinic's reports."
      >
        {text("calendarId", "Google Calendar ID", {
          description: "One calendar per clinic. It must be a Google Workspace calendar.",
        })}
        <FormField
          label="Report recipients"
          htmlFor="reportRecipients"
          description="Email addresses, separated by commas."
          error={errors.reportRecipients}
        >
          <Input
            id="reportRecipients"
            name="reportRecipients"
            defaultValue={clinic?.reportRecipients.join(", ") ?? ""}
            aria-invalid={Boolean(errors.reportRecipients)}
          />
        </FormField>
      </Section>

      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-4">
          <label htmlFor="active" className="flex items-center gap-3 text-sm">
            <Switch id="active" name="active" defaultChecked={clinic?.active ?? false} />
            <span>
              <span className="font-medium">Active</span>
              <span className="text-muted-foreground block">
                The AI receptionist only serves active clinics. Activating needs a Retell agent, a transfer number and
                the emergency settings.
              </span>
            </span>
          </label>
          <Button type="submit" disabled={pending}>
            {pending ? "Saving…" : "Save clinic"}
          </Button>
        </CardContent>
      </Card>
    </form>
  );
}
