/**
 * Zod schemas powering every Phase-2 form.
 * Keep field-level error messages farmer-friendly (short, plain Hindi/English).
 */

import { z } from "zod";

export const farmerSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Name is required")
    .max(80, "Name too long"),
  phone: z
    .string()
    .trim()
    .optional()
    .refine(
      (v) => !v || /^[6-9]\d{9}$/.test(v),
      "Enter a valid 10-digit mobile number",
    ),
  villageName: z.string().trim().max(60).optional(),
  address: z.string().trim().max(200).optional(),
  ratePerBigha: z.coerce
    .number({ invalid_type_error: "Enter a number" })
    .min(0, "Rate cannot be negative")
    .max(100000, "Rate looks too high"),
  notes: z.string().trim().max(500).optional(),
  photo: z.string().optional(),
});

export type FarmerFormValues = z.infer<typeof farmerSchema>;

export const irrigationSchema = z
  .object({
    farmerId: z.string().min(1, "Select a farmer"),
    motorId: z.string().min(1, "Select a motor"),
    dateStr: z.string().min(1, "Date is required"),
    startTimeStr: z.string().min(1, "Start time is required"),
    endTimeStr: z.string().optional(),
    bigha: z.coerce
      .number({ invalid_type_error: "Enter bigha" })
      .gt(0, "Bigha must be greater than 0")
      .max(10000, "Bigha too large"),
    ratePerBigha: z.coerce
      .number({ invalid_type_error: "Enter rate" })
      .min(0, "Rate cannot be negative"),
    remarks: z.string().trim().max(300).optional(),
  })
  .refine(
    (v) => !v.endTimeStr || v.endTimeStr >= v.startTimeStr,
    { message: "End time must be after start time", path: ["endTimeStr"] },
  );

export type IrrigationFormValues = z.infer<typeof irrigationSchema>;

export const irrigationEditSchema = z.object({
  farmerId: z.string().min(1, "Select a farmer"),
  motorId: z.string().min(1, "Select a motor"),
  villageId: z.string().optional(),
  startedAtLocal: z
    .string()
    .min(1, "Date and time are required")
    .refine(isValidLocalDateTime, "Enter a valid date and time"),
  durationHours: z.coerce
    .number({ invalid_type_error: "Enter duration in hours" })
    .finite("Enter a valid duration")
    .min(0, "Duration cannot be negative"),
  bigha: z.coerce
    .number({ invalid_type_error: "Enter area in bigha" })
    .finite("Enter a valid area")
    .gt(0, "Bigha must be greater than 0")
    .max(10000, "Bigha too large"),
  ratePerBigha: z.coerce
    .number({ invalid_type_error: "Enter rate" })
    .finite("Enter a valid rate")
    .min(0, "Rate cannot be negative"),
  amount: z.coerce
    .number({ invalid_type_error: "Enter amount" })
    .finite("Enter a valid amount")
    .min(0, "Amount cannot be negative"),
  remarks: z.string().trim().max(300, "Notes are too long").optional(),
});

export type IrrigationEditFormValues = z.infer<typeof irrigationEditSchema>;

function isValidLocalDateTime(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value);
  if (!match) return false;
  const [, yearText, monthText, dayText, hourText, minuteText] = match;
  if (!yearText || !monthText || !dayText || !hourText || !minuteText) return false;
  const [year, month, day, hour, minute] = [
    yearText,
    monthText,
    dayText,
    hourText,
    minuteText,
  ].map(Number);
  if (
    year === undefined ||
    month === undefined ||
    day === undefined ||
    hour === undefined ||
    minute === undefined
  ) {
    return false;
  }
  const date = new Date(year, month - 1, day, hour, minute);
  return (
    Number.isFinite(date.getTime()) &&
    date.getFullYear() === year &&
    date.getMonth() === month - 1 &&
    date.getDate() === day &&
    date.getHours() === hour &&
    date.getMinutes() === minute
  );
}

export const paymentSchema = z.object({
  farmerId: z.string().min(1, "Select a farmer"),
  direction: z.enum(["received", "paid"]),
  amount: z.coerce
    .number({ invalid_type_error: "Enter amount" })
    .gt(0, "Amount must be greater than 0"),
  method: z.enum(["cash", "upi", "bank", "cheque", "other"]),
  dateStr: z.string().min(1, "Date is required"),
  reference: z.string().trim().max(80).optional(),
  notes: z.string().trim().max(300).optional(),
});

export type PaymentFormValues = z.infer<typeof paymentSchema>;

export const milkPartySchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Party naam zaroori hai")
    .max(80, "Naam bahut lamba hai"),
  phone: z
    .string()
    .trim()
    .optional()
    .refine(
      (v) => !v || /^[6-9]\d{9}$/.test(v),
      "10-digit sahi mobile number daalein",
    ),
  defaultRatePerLitre: z.coerce
    .number({ invalid_type_error: "Rate darj karein" })
    .finite("Sahi rate daalein")
    .min(0, "Rate negative nahi ho sakta")
    .max(10000, "Rate bahut zyada lag raha hai"),
  defaultDailyLitres: z.coerce
    .number({ invalid_type_error: "Quantity darj karein" })
    .finite("Sahi quantity daalein")
    .min(0, "Quantity negative nahi ho sakti")
    .max(10000, "Quantity bahut zyada hai"),
  defaultDirection: z.enum(["IN", "OUT"]),
  notes: z.string().trim().max(500).optional(),
});

export type MilkPartyFormValues = z.infer<typeof milkPartySchema>;

export const milkEntrySchema = z.object({
  partyId: z.string().min(1, "Party chunein"),
  dateStr: z.string().min(1, "Date zaroori hai"),
  direction: z.enum(["IN", "OUT"]),
  quantityLitres: z.coerce
    .number({ invalid_type_error: "Litres darj karein" })
    .finite("Sahi litres daalein")
    .gt(0, "Quantity 0 se zyada honi chahiye")
    .max(10000, "Quantity bahut zyada hai"),
  ratePerLitre: z.coerce
    .number({ invalid_type_error: "Rate darj karein" })
    .finite("Sahi rate daalein")
    .min(0, "Rate negative nahi ho sakta")
    .max(10000, "Rate bahut zyada lag raha hai"),
  notes: z.string().trim().max(300).optional(),
});

export type MilkEntryFormValues = z.infer<typeof milkEntrySchema>;

export const milkPaymentSchema = z.object({
  partyId: z.string().min(1, "Party chunein"),
  direction: z.enum(["paid", "received"]),
  amount: z.coerce
    .number({ invalid_type_error: "Amount darj karein" })
    .finite("Sahi amount daalein")
    .gt(0, "Amount 0 se zyada hona chahiye"),
  dateStr: z.string().min(1, "Date zaroori hai"),
  notes: z.string().trim().max(300).optional(),
});

export type MilkPaymentFormValues = z.infer<typeof milkPaymentSchema>;

export const workerSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Majdoor ka naam zaroori hai")
    .max(80, "Naam bahut lamba hai"),
  phone: z
    .string()
    .trim()
    .optional()
    .refine(
      (v) => !v || /^[6-9]\d{9}$/.test(v),
      "10-digit sahi mobile number daalein",
    ),
  villageId: z.string().trim().optional(),
  skill: z.string().trim().max(80, "Skill bahut lambi hai").optional(),
  wageType: z.enum(["daily", "hourly", "contract"]),
  defaultWage: z.coerce
    .number({ invalid_type_error: "Rozana majdoori (₹) darj karein" })
    .finite("Sahi amount daalein")
    .min(0, "Majdoori negative nahi ho sakti")
    .max(100000, "Amount bahut zyada lag raha hai"),
  linkedFarmerId: z.string().trim().optional(),
});

export type WorkerFormValues = z.infer<typeof workerSchema>;

export const attendanceEntrySchema = z.object({
  workerId: z.string().min(1, "Majdoor chunein"),
  dateStr: z.string().min(1, "Date zaroori hai"),
  siteType: z.enum(["ghar", "khet", "dukan", "other"]),
  workType: z.string().trim().max(80, "Kaam ka naam bahut lamba hai").optional(),
  payType: z.enum(["daily", "piece"]),
  dayFraction: z.coerce
    .number({ invalid_type_error: "Din/fraction darj karein" })
    .finite("Sahi fraction daalein")
    .min(0, "Fraction negative nahi ho sakta")
    .max(5, "Fraction 5 se zyada nahi ho sakta"),
  quantity: z.coerce
    .number({ invalid_type_error: "Quantity darj karein" })
    .finite("Sahi quantity daalein")
    .min(0, "Quantity negative nahi ho sakti")
    .max(100000, "Quantity bahut zyada hai"),
  rate: z.coerce
    .number({ invalid_type_error: "Rate darj karein" })
    .finite("Sahi rate daalein")
    .min(0, "Rate negative nahi ho sakta")
    .max(100000, "Rate bahut zyada hai"),
  wageAmount: z.coerce
    .number({ invalid_type_error: "Wage amount darj karein" })
    .finite("Sahi amount daalein")
    .min(0, "Wage amount negative nahi ho sakta")
    .max(1000000, "Wage amount bahut zyada hai"),
  paid: z.boolean(),
  notes: z.string().trim().max(300, "Notes bahut lambe hain").optional(),
});

export type AttendanceEntryFormValues = z.infer<typeof attendanceEntrySchema>;

export const workerPaymentSchema = z.object({
  workerId: z.string().min(1, "Majdoor chunein"),
  type: z.enum(["advance", "payment"]),
  amount: z.coerce
    .number({ invalid_type_error: "Amount darj karein" })
    .finite("Sahi amount daalein")
    .gt(0, "Amount 0 se zyada hona chahiye")
    .max(10000000, "Amount bahut zyada hai"),
  dateStr: z.string().min(1, "Date zaroori hai"),
  note: z.string().trim().max(300, "Note bahut lamba hai").optional(),
});

export type WorkerPaymentFormValues = z.infer<typeof workerPaymentSchema>;
