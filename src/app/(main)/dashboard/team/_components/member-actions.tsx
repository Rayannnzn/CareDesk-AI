"use client";

import { type FormEvent, useState, useTransition } from "react";

import { useRouter } from "next/navigation";

import { EllipsisVertical } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { ROLE_ADMIN, ROLE_LABELS, ROLE_OPERATOR } from "@/lib/roles";
import { setMemberActive, setMemberPassword, setMemberRole } from "@/server/team/actions";
import type { ActionResult } from "@/server/validation";

import { FormField } from "../../_components/form-field";

interface Member {
  id: string;
  name: string;
  role: string;
  active: boolean;
}

export function MemberActions({ member, isSelf }: { member: Member; isSelf: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [passwordError, setPasswordError] = useState<string>();
  const otherRole = member.role === ROLE_ADMIN ? ROLE_OPERATOR : ROLE_ADMIN;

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

  function onPasswordSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    startTransition(async () => {
      const result = await setMemberPassword(member.id, form);
      if (!result.ok) {
        setPasswordError(Object.values(result.errors)[0]);
        return;
      }
      toast.success("Password changed.");
      setPasswordOpen(false);
      setPasswordError(undefined);
    });
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${member.name}`} disabled={pending}>
            <EllipsisVertical />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={() => setPasswordOpen(true)}>Set new password</DropdownMenuItem>
          {/* An admin cannot demote or deactivate themselves, so the team always keeps an admin. */}
          {!isSelf && (
            <>
              <DropdownMenuItem
                onSelect={() =>
                  run(() => setMemberRole(member.id, otherRole), `Role changed to ${ROLE_LABELS[otherRole]}.`)
                }
              >
                Make {ROLE_LABELS[otherRole]}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                variant={member.active ? "destructive" : "default"}
                onSelect={() =>
                  run(
                    () => setMemberActive(member.id, !member.active),
                    member.active ? "Account deactivated." : "Account reactivated.",
                  )
                }
              >
                {member.active ? "Deactivate account" : "Reactivate account"}
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog
        open={passwordOpen}
        onOpenChange={(open) => {
          setPasswordOpen(open);
          if (!open) setPasswordError(undefined);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Set new password</DialogTitle>
            <DialogDescription>
              {isSelf
                ? "This changes your own password."
                : `${member.name} will be logged out everywhere and must use the new password.`}
            </DialogDescription>
          </DialogHeader>
          <form noValidate onSubmit={onPasswordSubmit} className="flex flex-col gap-4">
            <FormField
              label="New password"
              htmlFor={`password-${member.id}`}
              description="At least 12 characters."
              error={passwordError}
            >
              <Input
                id={`password-${member.id}`}
                name="password"
                type="password"
                autoComplete="new-password"
                aria-invalid={Boolean(passwordError)}
                autoFocus
              />
            </FormField>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setPasswordOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={pending}>
                {pending ? "Saving…" : "Set password"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
