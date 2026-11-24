"use client";

import { Pencil, Plus } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { saveTask } from "@/server/tasks/actions";

import { FormDialog } from "../../_components/form-dialog";
import { FormField } from "../../_components/form-field";

export interface TaskFormData {
  id: string;
  title: string;
  description: string | null;
  /** Clinic-local `YYYY-MM-DDTHH:MM`, or empty. */
  dueAtLocal: string;
  assignedToId: string | null;
  urgent: boolean;
}

/** Adds a task, or edits the one passed in. New tasks can be linked to a customer or lead. */
export function TaskDialog({
  clinicId,
  timezoneLabel,
  assignees,
  task,
  customerId,
  leadId,
}: {
  clinicId: string;
  timezoneLabel: string;
  assignees: ReadonlyArray<{ id: string; name: string }>;
  task?: TaskFormData;
  customerId?: string;
  leadId?: string;
}) {
  return (
    <FormDialog
      trigger={
        task ? (
          <Button variant="ghost" size="icon-sm" aria-label={`Edit task: ${task.title}`}>
            <Pencil />
          </Button>
        ) : (
          <Button size="sm">
            <Plus /> Add task
          </Button>
        )
      }
      title={task ? "Edit task" : "Add task"}
      submitLabel="Save task"
      successMessage="Task saved."
      action={(form) => saveTask(clinicId, task?.id ?? null, form)}
    >
      {(errors) => (
        <>
          {!task && customerId && <input type="hidden" name="customerId" value={customerId} />}
          {!task && leadId && <input type="hidden" name="leadId" value={leadId} />}
          <FormField label="Title" htmlFor="task-title" error={errors.title}>
            <Input id="task-title" name="title" defaultValue={task?.title ?? ""} aria-invalid={Boolean(errors.title)} />
          </FormField>
          <FormField label="Details" htmlFor="task-description" error={errors.description}>
            <Textarea id="task-description" name="description" rows={3} defaultValue={task?.description ?? ""} />
          </FormField>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              label="Due"
              htmlFor="task-due"
              description={`In clinic time (${timezoneLabel}).`}
              error={errors.dueAt}
            >
              <Input id="task-due" name="dueAt" type="datetime-local" defaultValue={task?.dueAtLocal ?? ""} />
            </FormField>
            <FormField label="Assigned to" htmlFor="task-assignee" error={errors.assignedToId}>
              <NativeSelect id="task-assignee" name="assignedToId" defaultValue={task?.assignedToId ?? ""}>
                <NativeSelectOption value="">Unassigned</NativeSelectOption>
                {assignees.map((member) => (
                  <NativeSelectOption key={member.id} value={member.id}>
                    {member.name}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </FormField>
          </div>
          <label htmlFor="task-urgent" className="flex items-center gap-2 text-sm">
            <Checkbox id="task-urgent" name="urgent" defaultChecked={task?.urgent ?? false} />
            Urgent
          </label>
        </>
      )}
    </FormDialog>
  );
}
