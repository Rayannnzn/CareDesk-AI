"use client";

import { Pencil, Plus } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import type { LeadStatus } from "@/generated/prisma/enums";
import { LEAD_STATUS_LABELS } from "@/lib/labels";
import { createLead, updateLead } from "@/server/crm/actions";

import { FormDialog } from "../../_components/form-dialog";
import { FormField } from "../../_components/form-field";

/** Adds a lead by hand. The customer is matched by phone number, or created. */
export function AddLeadDialog({ clinicId }: { clinicId: string }) {
  return (
    <FormDialog
      trigger={
        <Button size="sm">
          <Plus /> Add lead
        </Button>
      }
      title="Add lead"
      description="If a customer with this phone number exists, the lead is added to them."
      submitLabel="Save lead"
      successMessage="Lead added."
      action={(form) => createLead(clinicId, form)}
    >
      {(errors) => (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="First name" htmlFor="lead-first-name" error={errors.firstName}>
              <Input id="lead-first-name" name="firstName" aria-invalid={Boolean(errors.firstName)} />
            </FormField>
            <FormField label="Last name" htmlFor="lead-last-name" error={errors.lastName}>
              <Input id="lead-last-name" name="lastName" aria-invalid={Boolean(errors.lastName)} />
            </FormField>
          </div>
          <FormField label="Phone" htmlFor="lead-phone" error={errors.phone}>
            <Input
              id="lead-phone"
              name="phone"
              type="tel"
              placeholder="(202) 555-0100"
              aria-invalid={Boolean(errors.phone)}
            />
          </FormField>
          <FormField label="Notes" htmlFor="lead-notes" error={errors.notes}>
            <Textarea id="lead-notes" name="notes" rows={3} />
          </FormField>
        </>
      )}
    </FormDialog>
  );
}

export interface LeadFormData {
  id: string;
  customerName: string;
  status: LeadStatus;
  assignedToId: string | null;
  notes: string | null;
}

/** Changes a lead's status, owner and notes. */
export function EditLeadDialog({
  clinicId,
  lead,
  assignees,
}: {
  clinicId: string;
  lead: LeadFormData;
  assignees: ReadonlyArray<{ id: string; name: string }>;
}) {
  return (
    <FormDialog
      trigger={
        <Button variant="ghost" size="icon-sm" aria-label={`Edit lead for ${lead.customerName}`}>
          <Pencil />
        </Button>
      }
      title={`Lead: ${lead.customerName}`}
      submitLabel="Save lead"
      successMessage="Lead updated."
      action={(form) => updateLead(clinicId, lead.id, form)}
    >
      {(errors) => (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Status" htmlFor={`lead-status-${lead.id}`} error={errors.status}>
              <NativeSelect id={`lead-status-${lead.id}`} name="status" defaultValue={lead.status}>
                {Object.entries(LEAD_STATUS_LABELS).map(([value, label]) => (
                  <NativeSelectOption key={value} value={value}>
                    {label}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </FormField>
            <FormField label="Assigned to" htmlFor={`lead-assignee-${lead.id}`} error={errors.assignedToId}>
              <NativeSelect id={`lead-assignee-${lead.id}`} name="assignedToId" defaultValue={lead.assignedToId ?? ""}>
                <NativeSelectOption value="">Unassigned</NativeSelectOption>
                {assignees.map((member) => (
                  <NativeSelectOption key={member.id} value={member.id}>
                    {member.name}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </FormField>
          </div>
          <FormField label="Notes" htmlFor={`lead-notes-${lead.id}`} error={errors.notes}>
            <Textarea id={`lead-notes-${lead.id}`} name="notes" rows={4} defaultValue={lead.notes ?? ""} />
          </FormField>
        </>
      )}
    </FormDialog>
  );
}
