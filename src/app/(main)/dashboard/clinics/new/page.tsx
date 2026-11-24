import type { Metadata } from "next";

import { requireAdmin } from "@/server/session";

import { ClinicForm } from "../_components/clinic-form";

export const metadata: Metadata = { title: "New clinic" };

export default async function NewClinicPage() {
  await requireAdmin();

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-4">
      <div>
        <h1 className="text-xl font-semibold">New clinic</h1>
        <p className="text-muted-foreground text-sm">
          Save the details first. You can add services and activate the clinic afterwards.
        </p>
      </div>
      <ClinicForm clinic={null} />
    </div>
  );
}
