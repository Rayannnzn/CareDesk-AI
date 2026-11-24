"use client";

import { type FormEvent, type ReactNode, useState, useTransition } from "react";

import { useRouter } from "next/navigation";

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
import type { FieldErrors } from "@/server/clinics/schema";
import type { ActionResult } from "@/server/validation";

/**
 * A dialog holding one form that is saved through a server action. It keeps what was typed
 * when the server sends validation errors back, and refreshes the page on success.
 */
export function FormDialog({
  trigger,
  title,
  description,
  submitLabel,
  successMessage,
  action,
  children,
}: {
  trigger: ReactNode;
  title: string;
  description?: string;
  submitLabel: string;
  successMessage: string;
  action: (form: FormData) => Promise<ActionResult>;
  /** Renders the fields. Receives the server's validation messages, keyed by field name. */
  children: (errors: FieldErrors) => ReactNode;
}) {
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
      const result = await action(form);
      if (!result.ok) {
        setErrors(result.errors);
        return;
      }
      toast.success(successMessage);
      onOpenChange(false);
      router.refresh();
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        <form noValidate onSubmit={onSubmit} className="flex flex-col gap-4">
          {children(errors)}
          {errors.form && <FieldError>{errors.form}</FieldError>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? "Saving…" : submitLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
