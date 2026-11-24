"use client";

import { useState } from "react";

import { Plus } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { bookForCustomer } from "@/server/appointments/actions";

import { FormDialog } from "../../_components/form-dialog";
import { FormField } from "../../_components/form-field";
import { SlotPicker } from "./slot-picker";

/** Books an appointment by hand, for example when a customer phones the team directly. */
export function BookDialog({
  clinicId,
  today,
  timezoneLabel,
  services,
}: {
  clinicId: string;
  today: string;
  timezoneLabel: string;
  services: ReadonlyArray<{ id: string; name: string; durationMinutes: number }>;
}) {
  const [serviceId, setServiceId] = useState("");

  return (
    <FormDialog
      trigger={
        <Button size="sm" disabled={services.length === 0}>
          <Plus /> Book appointment
        </Button>
      }
      title="Book appointment"
      description={`Times are in clinic time (${timezoneLabel}). The customer is matched by phone number.`}
      submitLabel="Book appointment"
      successMessage="Appointment booked."
      action={(form) => bookForCustomer(clinicId, form)}
    >
      {(errors) => (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="First name" htmlFor="booking-first-name" error={errors.firstName}>
              <Input id="booking-first-name" name="firstName" aria-invalid={Boolean(errors.firstName)} />
            </FormField>
            <FormField label="Last name" htmlFor="booking-last-name" error={errors.lastName}>
              <Input id="booking-last-name" name="lastName" aria-invalid={Boolean(errors.lastName)} />
            </FormField>
          </div>
          <FormField label="Phone" htmlFor="booking-phone" error={errors.phone}>
            <Input
              id="booking-phone"
              name="phone"
              type="tel"
              placeholder="(202) 555-0100"
              aria-invalid={Boolean(errors.phone)}
            />
          </FormField>
          <FormField label="Service" htmlFor="booking-service" error={errors.serviceId}>
            <NativeSelect
              id="booking-service"
              name="serviceId"
              value={serviceId}
              onChange={(event) => setServiceId(event.target.value)}
            >
              <NativeSelectOption value="">Choose a service</NativeSelectOption>
              {services.map((service) => (
                <NativeSelectOption key={service.id} value={service.id}>
                  {service.name} ({service.durationMinutes} min)
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </FormField>
          <SlotPicker clinicId={clinicId} serviceId={serviceId} today={today} error={errors.startsAt} />
        </>
      )}
    </FormDialog>
  );
}
