import { z } from "zod";

/** Zod schemas ที่ใช้ร่วมกัน: ตรวจข้อมูลจาก localStorage และฟอร์ม */

const categoryId = z.enum(["food", "craft", "art", "culture", "community", "history", "cafe"]);

export const tripInputSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  start: z.number().int().min(0).max(24 * 60),
  end: z.number().int().min(0).max(24 * 60),
  startPoint: z.string().min(1),
  endPoint: z.string().nullable(),
  clusterPref: z.enum(["any", "siam", "oldtown", "riverside"]),
  districtPref: z.string().default("any"),
  people: z.number().int().min(1).max(20),
  budget: z.number().min(0),
  budgetMode: z.enum(["total", "perPerson"]),
  mode: z.enum(["auto", "walk_transit", "taxi"]),
  interests: z.array(categoryId),
  indoorOnly: z.boolean(),
  requireCafe: z.boolean(),
  lowWalk: z.boolean(),
  photo: z.boolean(),
  includeLunch: z.boolean(),
  pace: z.number().int().min(1).max(5),
  note: z.string().max(500),
});

export const tripSettingsSchema = tripInputSchema.refine((v) => v.end - v.start >= 60, {
  message: "เวลาจบต้องหลังเวลาเริ่มอย่างน้อย 1 ชั่วโมง",
  path: ["end"],
});

const planItemSchema = z.object({
  activityId: z.string(),
  pinnedStart: z.number().optional(),
  booking: z.enum(["none", "channel_viewed", "confirmed_demo"]),
  cancelledByOrganizer: z.boolean().optional(),
  bufferAdjust: z.number().optional(),
  reasons: z.array(z.string()).optional(),
  change: z
    .object({
      kind: z.enum(["reduce_people", "cancel", "reschedule"]),
      fromPeople: z.number(),
      toPeople: z.number(),
      requestedAt: z.string(),
      status: z.enum(["draft", "sent", "confirmed_demo"]),
      note: z.string().optional(),
    })
    .optional(),
});

export const planSchema = z.object({
  id: z.string(),
  title: z.string(),
  input: tripInputSchema,
  items: z.array(planItemSchema),
  returnBufferAdjust: z.number().optional(),
  isDemo: z.boolean(),
  savedAt: z.string().nullable(),
  createdAt: z.string(),
});

export const eventSchema = z.object({
  type: z.enum(["view_booking_channel", "organizer_confirmed_demo", "plan_saved", "plan_created", "help_opened", "ride_handoff"]),
  activityId: z.string().optional(),
  provider: z.string().optional(),
  planId: z.string().optional(),
  at: z.string(),
  demo: z.boolean(),
});

export const feedbackSchema = z.object({
  planId: z.string(),
  matched: z.enum(["yes", "partly", "no"]),
  lessTime: z.enum(["yes", "same", "no"]),
  comment: z.string().max(1000),
  at: z.string(),
});

export const incidentSchema = z.object({
  planId: z.string(),
  activityId: z.string(),
  kind: z.enum(["not_as_described", "no_show", "customer_cancel", "emergency_note"]),
  detail: z.string().min(1, "กรุณาระบุรายละเอียด").max(1000),
  at: z.string(),
});

export const organizerLeadSchema = z.object({
  name: z.string().min(2, "กรุณากรอกชื่อผู้ติดต่อ"),
  business: z.string().min(2, "กรุณากรอกชื่อกิจการ"),
  category: categoryId,
  area: z.string().min(2, "กรุณาระบุย่าน"),
  contact: z.string().min(5, "กรุณาระบุช่องทางติดต่อ (อีเมล/LINE/โทร)"),
  slots: z.string().max(300),
  cutoffHours: z.number().int().min(0).max(168),
  refundBeforePct: z.number().int().min(0).max(100),
  refundAfterPct: z.number().int().min(0).max(100),
  substituteAllowed: z.boolean(),
  reschedule: z.string().min(2, "กรุณาระบุเงื่อนไขเลื่อนรอบ (หรือพิมพ์ “เลื่อนไม่ได้”)").max(200),
  belowMinimum: z.string().max(200),
  consent: z.literal(true, { error: "กรุณายินยอมให้เก็บข้อมูลเพื่อติดต่อกลับ" }),
  at: z.string(),
});

export type AppEvent = z.infer<typeof eventSchema>;
export type Feedback = z.infer<typeof feedbackSchema>;
export type Incident = z.infer<typeof incidentSchema>;
export type OrganizerLead = z.infer<typeof organizerLeadSchema>;
