"use client";

import { useTransition } from "react";

import { useRouter } from "next/navigation";

import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import type { TaskStatus } from "@/generated/prisma/enums";
import { TASK_STATUS_LABELS } from "@/lib/labels";
import { setTaskStatus } from "@/server/tasks/actions";

/** Changes a task's status straight from the list. */
export function TaskStatusSelect({
  clinicId,
  taskId,
  title,
  status,
}: {
  clinicId: string;
  taskId: string;
  title: string;
  status: TaskStatus;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  return (
    <NativeSelect
      size="sm"
      aria-label={`Status of task: ${title}`}
      value={status}
      disabled={pending}
      onChange={(event) => {
        const next = event.target.value;
        startTransition(async () => {
          await setTaskStatus(clinicId, taskId, next);
          router.refresh();
        });
      }}
    >
      {Object.entries(TASK_STATUS_LABELS).map(([value, label]) => (
        <NativeSelectOption key={value} value={value}>
          {label}
        </NativeSelectOption>
      ))}
    </NativeSelect>
  );
}
