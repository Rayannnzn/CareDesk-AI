import Link from "next/link";
import { notFound } from "next/navigation";

import { ChevronLeft } from "lucide-react";
import type { Metadata } from "next";

import { Badge } from "@/components/ui/badge";
import { forClinic } from "@/server/clinic-scope";
import { businessHoursSchema } from "@/server/clinics/business-hours";
import { prisma } from "@/server/db";
import { requireAdmin } from "@/server/session";

import { ClinicForm } from "../_components/clinic-form";
import { ServicesCard } from "../_components/services-card";

export const metadata: Metadata = { title: "Clinic settings" };

export default async function ClinicPage({ params }: { params: Promise<{ clinicId: string }> }) {
  await requireAdmin();
  const { clinicId } = await params;

  const clinic = await prisma.clinic.findUnique({ where: { id: clinicId } });
  if (!clinic) notFound();

  const services = await forClinic(clinic.id).service.findMany({
    select: { id: true, name: true, durationMinutes: true, active: true },
    orderBy: [{ active: "desc" }, { name: "asc" }],
  });
  // Stored as JSON, so re-check the shape before the form relies on it.
  const hours = businessHoursSchema.safeParse(clinic.businessHours);

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-4">
      <div className="flex flex-col gap-1">
        <Link
          href="/dashboard/clinics"
          className="text-muted-foreground hover:text-foreground flex w-fit items-center gap-1 text-sm"
        >
          <ChevronLeft className="size-4" /> Clinics
        </Link>
        <div className="flex items-center gap-2">
          <h1 className="text-xl font-semibold">{clinic.name}</h1>
          <Badge variant={clinic.active ? "secondary" : "outline"}>{clinic.active ? "Active" : "Inactive"}</Badge>
        </div>
      </div>
      <ServicesCard clinicId={clinic.id} services={services} />
      <ClinicForm
        clinic={{
          ...clinic,
          businessHours: hours.success
            ? hours.data
            : { mon: null, tue: null, wed: null, thu: null, fri: null, sat: null, sun: null },
        }}
      />
    </div>
  );
}
