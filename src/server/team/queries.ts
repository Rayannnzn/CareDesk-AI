import { prisma } from "@/server/db";

/** Active team members, for "assigned to" dropdowns. */
export function listAssignees() {
  return prisma.user.findMany({
    where: { banned: { not: true } },
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  });
}

/** True when the ID belongs to an active team member. */
export async function isAssignable(userId: string): Promise<boolean> {
  return (await prisma.user.count({ where: { id: userId, banned: { not: true } } })) > 0;
}
