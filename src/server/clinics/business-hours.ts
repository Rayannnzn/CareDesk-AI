import { z } from "zod";

export const WEEKDAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;
export type Weekday = (typeof WEEKDAYS)[number];

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use 24-hour HH:MM");

/** One opening period per day, in the clinic's own timezone. `null` means closed. */
const day = z
  .object({ open: time, close: time })
  .refine((hours) => hours.open < hours.close, "Closing time must be after opening time")
  .nullable();

export const businessHoursSchema = z.object({
  mon: day,
  tue: day,
  wed: day,
  thu: day,
  fri: day,
  sat: day,
  sun: day,
});

export type BusinessHours = z.infer<typeof businessHoursSchema>;
