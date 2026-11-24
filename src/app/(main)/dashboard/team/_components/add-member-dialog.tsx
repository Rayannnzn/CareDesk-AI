"use client";

import { type FormEvent, useState, useTransition } from "react";

import { useRouter } from "next/navigation";

import { Plus } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { FieldError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { ROLE_ADMIN, ROLE_LABELS, ROLE_OPERATOR } from "@/lib/roles";
import type { FieldErrors } from "@/server/clinics/schema";
import { createMember } from "@/server/team/actions";

import { FormField } from "../../_components/form-field";

export function AddMemberDialog() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [errors, setErrors] = useState<FieldErrors>({});

  function onOpenChange(next: boolean) {
    setOpen(next);
    if (!next) setErrors({});
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    startTransition(async () => {
      const result = await createMember(form);
      if (!result.ok) {
        setErrors(result.errors);
        return;
      }
      toast.success("Team member added.");
      onOpenChange(false);
      router.refresh();
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button size="sm">
          <Plus /> Add member
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add team member</DialogTitle>
          <DialogDescription>
            Give them the temporary password yourself. The platform does not send emails.
          </DialogDescription>
        </DialogHeader>
        <form noValidate onSubmit={onSubmit} className="flex flex-col gap-4">
          <FormField label="Name" htmlFor="member-name" error={errors.name}>
            <Input id="member-name" name="name" autoComplete="off" aria-invalid={Boolean(errors.name)} autoFocus />
          </FormField>
          <FormField label="Email" htmlFor="member-email" error={errors.email}>
            <Input
              id="member-email"
              name="email"
              type="email"
              autoComplete="off"
              aria-invalid={Boolean(errors.email)}
            />
          </FormField>
          <FormField label="Role" htmlFor="member-role" error={errors.role}>
            <NativeSelect id="member-role" name="role" defaultValue={ROLE_OPERATOR}>
              <NativeSelectOption value={ROLE_OPERATOR}>{ROLE_LABELS[ROLE_OPERATOR]}</NativeSelectOption>
              <NativeSelectOption value={ROLE_ADMIN}>{ROLE_LABELS[ROLE_ADMIN]}</NativeSelectOption>
            </NativeSelect>
          </FormField>
          <FormField
            label="Temporary password"
            htmlFor="member-password"
            description="At least 12 characters."
            error={errors.password}
          >
            <Input
              id="member-password"
              name="password"
              type="password"
              autoComplete="new-password"
              aria-invalid={Boolean(errors.password)}
            />
          </FormField>
          {errors.form && <FieldError>{errors.form}</FieldError>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? "Adding…" : "Add member"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
