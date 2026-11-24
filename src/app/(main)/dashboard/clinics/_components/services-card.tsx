"use client";

import { type FormEvent, useState, useTransition } from "react";

import { useRouter } from "next/navigation";

import { Plus } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { saveService, setServiceActive } from "@/server/clinics/actions";
import type { FieldErrors } from "@/server/clinics/schema";

import { FormField } from "../../_components/form-field";

export interface ServiceRow {
  id: string;
  name: string;
  durationMinutes: number;
  active: boolean;
}

export function ServicesCard({ clinicId, services }: { clinicId: string; services: ServiceRow[] }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  // `null` closes the dialog, "new" adds a service, a row edits it.
  const [editing, setEditing] = useState<ServiceRow | "new" | null>(null);
  const [errors, setErrors] = useState<FieldErrors>({});
  const service = editing === "new" ? null : editing;

  function close() {
    setEditing(null);
    setErrors({});
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    startTransition(async () => {
      const result = await saveService(clinicId, service?.id ?? null, form);
      if (!result.ok) {
        setErrors(result.errors);
        return;
      }
      toast.success("Service saved.");
      close();
      router.refresh();
    });
  }

  function toggle(row: ServiceRow) {
    startTransition(async () => {
      await setServiceActive(clinicId, row.id, !row.active);
      router.refresh();
    });
  }

  return (
    <Card>
      <CardHeader className="border-b">
        <CardTitle>Services</CardTitle>
        <CardDescription>What callers can book. An appointment's length comes from its service.</CardDescription>
        <CardAction>
          <Button size="sm" onClick={() => setEditing("new")}>
            <Plus /> Add service
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent className="px-0">
        <Table className="**:data-[slot='table-cell']:px-4 **:data-[slot='table-head']:px-4">
          <TableHeader>
            <TableRow>
              <TableHead>Service</TableHead>
              <TableHead>Length</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {services.length === 0 ? (
              <TableRow>
                <TableCell colSpan={4} className="text-muted-foreground h-20 text-center">
                  No services yet. Add one so appointments can be booked.
                </TableCell>
              </TableRow>
            ) : (
              services.map((row) => (
                <TableRow key={row.id}>
                  <TableCell className="font-medium">{row.name}</TableCell>
                  <TableCell className="tabular-nums">{row.durationMinutes} min</TableCell>
                  <TableCell>
                    <Badge variant={row.active ? "secondary" : "outline"}>{row.active ? "Active" : "Inactive"}</Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <Button variant="ghost" size="sm" onClick={() => setEditing(row)}>
                      Edit
                    </Button>
                    <Button variant="ghost" size="sm" disabled={pending} onClick={() => toggle(row)}>
                      {row.active ? "Deactivate" : "Activate"}
                    </Button>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </CardContent>

      <Dialog open={editing !== null} onOpenChange={(open) => !open && close()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{service ? "Edit service" : "Add service"}</DialogTitle>
            <DialogDescription>The length sets how long each appointment for this service lasts.</DialogDescription>
          </DialogHeader>
          {/* The key resets the fields when a different service is opened. */}
          <form key={service?.id ?? "new"} noValidate onSubmit={onSubmit} className="flex flex-col gap-4">
            <FormField label="Name" htmlFor="service-name" error={errors.name}>
              <Input
                id="service-name"
                name="name"
                defaultValue={service?.name ?? ""}
                aria-invalid={Boolean(errors.name)}
                autoFocus
              />
            </FormField>
            <FormField label="Length (minutes)" htmlFor="service-duration" error={errors.durationMinutes}>
              <Input
                id="service-duration"
                name="durationMinutes"
                type="number"
                defaultValue={service?.durationMinutes ?? 30}
                aria-invalid={Boolean(errors.durationMinutes)}
              />
            </FormField>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={close}>
                Cancel
              </Button>
              <Button type="submit" disabled={pending}>
                {pending ? "Saving…" : "Save service"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
