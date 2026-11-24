/** Role names stored by Better Auth's admin plugin. Safe to import from client components. */
export const ROLE_ADMIN = "admin";
export const ROLE_OPERATOR = "user";

export const ROLE_LABELS: Record<string, string> = {
  [ROLE_ADMIN]: "Platform Admin",
  [ROLE_OPERATOR]: "Operator",
};
