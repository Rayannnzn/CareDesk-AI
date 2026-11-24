import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { createAuthMiddleware } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { admin } from "better-auth/plugins";

import { ROLE_ADMIN, ROLE_OPERATOR } from "@/lib/roles";
import { audit } from "@/server/audit";
import { prisma } from "@/server/db";

export { ROLE_ADMIN, ROLE_OPERATOR };

export const auth = betterAuth({
  database: prismaAdapter(prisma, { provider: "postgresql" }),
  emailAndPassword: {
    enabled: true,
    // Accounts are created by a platform admin only (PRD 4.1). There is no public sign-up.
    disableSignUp: true,
    minPasswordLength: 12,
  },
  hooks: {
    // Authentication events are part of the audit trail (PRD 6.5).
    after: createAuthMiddleware(async (ctx) => {
      if (ctx.path !== "/sign-in/email") return;
      const session = ctx.context.newSession;
      const email = typeof ctx.body?.email === "string" ? ctx.body.email.slice(0, 254) : undefined;
      await audit(
        session
          ? { actor: { type: "user", id: session.user.id }, action: "auth.login" }
          : { actor: { type: "system" }, action: "auth.login_failed", meta: { email } },
      );
    }),
  },
  // nextCookies must stay last so sign-in and sign-out can set cookies from server actions.
  plugins: [
    admin({
      defaultRole: ROLE_OPERATOR,
      adminRoles: [ROLE_ADMIN],
      // A "banned" user is a deactivated account, so say that at login.
      bannedUserMessage: "This account has been deactivated. Contact your administrator.",
    }),
    nextCookies(),
  ],
});
