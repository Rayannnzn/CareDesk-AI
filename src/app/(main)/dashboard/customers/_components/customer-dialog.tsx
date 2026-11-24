"use client";

import { Pencil, Plus } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { saveCustomer } from "@/server/crm/actions";

import { FormDialog } from "../../_components/form-dialog";
import { FormField } from "../../_components/form-field";

export interface CustomerFormData {
  id: string;
  firstName: string | null;
  lastName: string | null;
  phone: string;
  email: string | null;
  notes: string | null;
}

/** Adds a customer, or edits the one passed in. */
export function CustomerDialog({ clinicId, customer }: { clinicId: string; customer?: CustomerFormData }) {
  return (
    <FormDialog
      trigger={
        customer ? (
          <Button variant="outline" size="sm">
            <Pencil /> Edit
          </Button>
        ) : (
          <Button size="sm">
            <Plus /> Add customer
          </Button>
        )
      }
      title={customer ? "Edit customer" : "Add customer"}
      description="Customers are matched to calls by phone number."
      submitLabel="Save customer"
      successMessage="Customer saved."
      action={(form) => saveCustomer(clinicId, customer?.id ?? null, form)}
    >
      {(errors) => (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="First name" htmlFor="customer-first-name" error={errors.firstName}>
              <Input
                id="customer-first-name"
                name="firstName"
                defaultValue={customer?.firstName ?? ""}
                aria-invalid={Boolean(errors.firstName)}
              />
            </FormField>
            <FormField label="Last name" htmlFor="customer-last-name" error={errors.lastName}>
              <Input
                id="customer-last-name"
                name="lastName"
                defaultValue={customer?.lastName ?? ""}
                aria-invalid={Boolean(errors.lastName)}
              />
            </FormField>
          </div>
          <FormField label="Phone" htmlFor="customer-phone" error={errors.phone}>
            <Input
              id="customer-phone"
              name="phone"
              type="tel"
              placeholder="(202) 555-0100"
              defaultValue={customer?.phone ?? ""}
              aria-invalid={Boolean(errors.phone)}
            />
          </FormField>
          <FormField label="Email" htmlFor="customer-email" error={errors.email}>
            <Input
              id="customer-email"
              name="email"
              type="email"
              defaultValue={customer?.email ?? ""}
              aria-invalid={Boolean(errors.email)}
            />
          </FormField>
          <FormField
            label="Internal notes"
            htmlFor="customer-notes"
            description="Do not record clinical details here."
            error={errors.notes}
          >
            <Textarea id="customer-notes" name="notes" rows={3} defaultValue={customer?.notes ?? ""} />
          </FormField>
        </>
      )}
    </FormDialog>
  );
}
