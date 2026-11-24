"use client";

import { useTransition } from "react";

import { useRouter } from "next/navigation";

import { toast } from "sonner";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { cancelByTeam, closeByTeam, rescheduleByTeam } from "@/server/appointments/actions";
import type { ActionResult } from "@/server/validation";

import { FormDialog } from "../../_components/form-dialog";
import { SlotPicker } from "./slot-picker";

/** What can be done to one appointment: move or cancel it before it starts, close it afterwards. */
export function AppointmentActions({
  clinicId,
  today,
  appointment,
}: {
  clinicId: string;
  today: string;
  appointment: { id: string; serviceId: string; label: string; started: boolean };
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function run(action: () => Promise<ActionResult>, success: string) {
    startTransition(async () => {
      const result = await action();
      if (!result.ok) {
        toast.error(Object.values(result.errors)[0] ?? "Something went wrong.");
        return;
      }
      toast.success(success);
      router.refresh();
    });
  }

  if (appointment.started) {
    return (
      <div className="flex justify-end gap-1">
        <Button
          variant="ghost"
          size="sm"
          disabled={pending}
          onClick={() => run(() => closeByTeam(clinicId, appointment.id, "COMPLETED"), "Marked as completed.")}
        >
          Completed
        </Button>
        <Button
          variant="ghost"
          size="sm"
          disabled={pending}
          onClick={() => run(() => closeByTeam(clinicId, appointment.id, "NO_SHOW"), "Marked as a no-show.")}
        >
          No-show
        </Button>
      </div>
    );
  }

  return (
    <div className="flex justify-end gap-1">
      <FormDialog
        trigger={
          <Button variant="ghost" size="sm">
            Reschedule
          </Button>
        }
        title="Reschedule appointment"
        description={`${appointment.label}. The customer gets a text with the new time.`}
        submitLabel="Move appointment"
        successMessage="Appointment moved."
        action={(form) => rescheduleByTeam(clinicId, appointment.id, form)}
      >
        {(errors) => (
          <SlotPicker
            clinicId={clinicId}
            serviceId={appointment.serviceId}
            today={today}
            ignoreAppointmentId={appointment.id}
            error={errors.startsAt}
          />
        )}
      </FormDialog>

      <AlertDialog>
        <AlertDialogTrigger asChild>
          <Button variant="ghost" size="sm" disabled={pending}>
            Cancel
          </Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Cancel this appointment?</AlertDialogTitle>
            <AlertDialogDescription>
              {appointment.label}. The slot is freed and the customer gets a cancellation text.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep appointment</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => run(() => cancelByTeam(clinicId, appointment.id), "Appointment cancelled.")}
            >
              Cancel appointment
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
