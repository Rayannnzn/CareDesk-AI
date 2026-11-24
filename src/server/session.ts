import { cache } from "react";

import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { auth, ROLE_ADMIN } from "@/server/auth";

/** The verified session for this request, or null. Cached per request. */
export const getSession = cache(async () => auth.api.getSession({ headers: await headers() }));

/** Use in every dashboard page and server action. Sends anyone not logged in to the login page. */
export async function requireUser() {
  const session = await getSession();
  if (!session) redirect("/auth/login");
  return session.user;
}

/** As `requireUser`, and also refuses anyone who is not a Platform Admin. */
export async function requireAdmin() {
  const user = await requireUser();
  if (user.role !== ROLE_ADMIN) redirect("/unauthorized");
  return user;
}
