"use client";

import { useTransition } from "react";

import { useRouter } from "next/navigation";

import { Building2 } from "lucide-react";

import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { switchClinic } from "@/server/clinics/actions";

/** Chooses which clinic the dashboard shows. Every clinic-level screen follows this choice. */
export function ClinicSwitcher({
  clinics,
  currentId,
}: {
  clinics: ReadonlyArray<{ id: string; name: string }>;
  currentId: string | null;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  if (clinics.length === 0) {
    return <span className="text-muted-foreground text-sm">No clinics yet</span>;
  }

  return (
    <Select
      value={currentId ?? undefined}
      disabled={pending}
      onValueChange={(clinicId) =>
        startTransition(async () => {
          await switchClinic(clinicId);
          router.refresh();
        })
      }
    >
      <SelectTrigger size="sm" className="max-w-72" aria-label="Clinic">
        <Building2 />
        <SelectValue placeholder="Choose a clinic">
          {clinics.find((clinic) => clinic.id === currentId)?.name}
        </SelectValue>
      </SelectTrigger>
      <SelectContent position="popper" align="end">
        <SelectGroup>
          {clinics.map((clinic) => (
            <SelectItem key={clinic.id} value={clinic.id}>
              {clinic.name}
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  );
}
