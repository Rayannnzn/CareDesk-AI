import Link from "next/link";

import { Building2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";

/** Shown on clinic-level screens before the first clinic exists. */
export function NoClinic({ isAdmin }: { isAdmin: boolean }) {
  return (
    <Empty className="border">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Building2 />
        </EmptyMedia>
        <EmptyTitle>No clinics yet</EmptyTitle>
        <EmptyDescription>
          {isAdmin
            ? "Create a clinic to start tracking its calls, customers and appointments."
            : "Ask a Platform Admin to create the first clinic."}
        </EmptyDescription>
      </EmptyHeader>
      {isAdmin && (
        <EmptyContent>
          <Button size="sm" asChild>
            <Link href="/dashboard/clinics/new">New clinic</Link>
          </Button>
        </EmptyContent>
      )}
    </Empty>
  );
}
