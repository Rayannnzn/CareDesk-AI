"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";

import { z } from "zod";

import { audit } from "@/server/audit";
import { auth, ROLE_ADMIN, ROLE_OPERATOR } from "@/server/auth";
import { toFieldErrors } from "@/server/clinics/schema";
import { requireAdmin } from "@/server/session";
import { type ActionResult, formText, parseBoolean, parseId } from "@/server/validation";

const roleSchema = z.enum([ROLE_ADMIN, ROLE_OPERATOR], "Choose a role");
const passwordSchema = z.string().min(12, "Use at least 12 characters").max(128, "Use 128 characters or fewer");

const memberSchema = z.object({
  name: z.string().trim().min(1, "Enter a name").max(120, "Use 120 characters or fewer"),
  email: z.email("Enter a valid email address").max(254),
  role: roleSchema,
  password: passwordSchema,
});

/** Better Auth's own error text is safe to show (for example "User already exists"). */
function failure(error: unknown, field = "form"): ActionResult {
  return { ok: false, errors: { [field]: error instanceof Error ? error.message : "Something went wrong" } };
}

/** Every call below also passes the request headers, so Better Auth re-checks the admin itself. */
export async function createMember(form: FormData): Promise<ActionResult> {
  const admin = await requireAdmin();
  const parsed = memberSchema.safeParse({
    name: formText(form, "name"),
    email: formText(form, "email"),
    role: formText(form, "role"),
    password: formText(form, "password"),
  });
  if (!parsed.success) return { ok: false, errors: toFieldErrors(parsed.error) };

  try {
    const { user } = await auth.api.createUser({ body: parsed.data, headers: await headers() });
    await audit({
      actor: { type: "user", id: admin.id },
      action: "member.created",
      entityType: "User",
      entityId: user.id,
    });
  } catch (error) {
    return failure(error, "email");
  }
  revalidatePath("/dashboard/team");
  return { ok: true };
}

export async function setMemberRole(userIdInput: string, roleInput: string): Promise<ActionResult> {
  const admin = await requireAdmin();
  const userId = parseId(userIdInput);
  const role = roleSchema.parse(roleInput);
  if (userId === admin.id) return failure(new Error("You cannot change your own role"));

  try {
    await auth.api.setRole({ body: { userId, role }, headers: await headers() });
  } catch (error) {
    return failure(error);
  }
  await audit({
    actor: { type: "user", id: admin.id },
    action: "member.role_changed",
    entityType: "User",
    entityId: userId,
    meta: { role },
  });
  revalidatePath("/dashboard/team");
  return { ok: true };
}

/** An admin sets a new password for a locked-out member. Their existing sessions are ended. */
export async function setMemberPassword(userIdInput: string, form: FormData): Promise<ActionResult> {
  const admin = await requireAdmin();
  const userId = parseId(userIdInput);
  const parsed = passwordSchema.safeParse(formText(form, "password"));
  if (!parsed.success)
    return { ok: false, errors: { password: parsed.error.issues[0]?.message ?? "Invalid password" } };

  try {
    const requestHeaders = await headers();
    await auth.api.setUserPassword({ body: { userId, newPassword: parsed.data }, headers: requestHeaders });
    if (userId !== admin.id) await auth.api.revokeUserSessions({ body: { userId }, headers: requestHeaders });
  } catch (error) {
    return failure(error, "password");
  }
  await audit({
    actor: { type: "user", id: admin.id },
    action: "member.password_reset",
    entityType: "User",
    entityId: userId,
  });
  return { ok: true };
}

/** Deactivating bans the account, which ends its sessions and blocks login. */
export async function setMemberActive(userIdInput: string, activeInput: boolean): Promise<ActionResult> {
  const admin = await requireAdmin();
  const userId = parseId(userIdInput);
  const active = parseBoolean(activeInput);
  if (userId === admin.id) return failure(new Error("You cannot deactivate your own account"));

  try {
    const requestHeaders = await headers();
    if (active) await auth.api.unbanUser({ body: { userId }, headers: requestHeaders });
    else await auth.api.banUser({ body: { userId, banReason: "Deactivated by an admin" }, headers: requestHeaders });
  } catch (error) {
    return failure(error);
  }
  await audit({
    actor: { type: "user", id: admin.id },
    action: active ? "member.activated" : "member.deactivated",
    entityType: "User",
    entityId: userId,
  });
  revalidatePath("/dashboard/team");
  return { ok: true };
}
