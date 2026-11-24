import type { Prisma } from "@/generated/prisma/client";
import type { ClinicDb } from "@/server/clinic-scope";

export function customerName(customer: { firstName: string | null; lastName: string | null }): string {
  return [customer.firstName, customer.lastName].filter(Boolean).join(" ") || "Unknown caller";
}

/** Every word typed must match the customer's name, email or phone number. */
export function customerSearch(query: string): Prisma.CustomerWhereInput {
  const words = query.split(/\s+/).filter(Boolean).slice(0, 5);
  return {
    AND: words.map((word) => {
      const digits = word.replace(/\D/g, "");
      return {
        OR: [
          { firstName: { contains: word, mode: "insensitive" } },
          { lastName: { contains: word, mode: "insensitive" } },
          { email: { contains: word, mode: "insensitive" } },
          ...(digits.length >= 3 ? [{ phone: { contains: digits } }] : []),
        ],
      };
    }),
  };
}

/**
 * Returns the clinic's customer with this phone number, creating it if needed. Safe when
 * two requests arrive together: the database allows one customer per phone per clinic.
 * A name is only filled in where the existing record has none.
 */
export async function findOrCreateCustomer(
  db: ClinicDb,
  clinicId: string,
  input: { phone: string; firstName?: string | null; lastName?: string | null },
) {
  const customer = await db.customer.upsert({
    where: { clinicId_phone: { clinicId, phone: input.phone } },
    create: { clinicId, phone: input.phone, firstName: input.firstName, lastName: input.lastName },
    update: {},
  });
  const missing = {
    firstName: customer.firstName ? undefined : (input.firstName ?? undefined),
    lastName: customer.lastName ? undefined : (input.lastName ?? undefined),
  };
  if (!missing.firstName && !missing.lastName) return customer;
  return db.customer.update({ where: { id: customer.id }, data: missing });
}
