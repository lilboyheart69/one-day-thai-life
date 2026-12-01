import { activityById } from "@/data/activities";
import { baht, dateThai, hhmm, tx } from "./format";
import { activityCost } from "./timeline";
import type { Activity, ChangeKind, ChangePolicy, Plan, PlanItem, TimelineEntry } from "./types";

/**
 * ประเมินผลเมื่อเปลี่ยนการจองหลังจองแล้ว (ลดจำนวนคน / ยกเลิก / เลื่อนรอบ)
 * ตัวเลขทั้งหมดเป็น "ค่าประมาณตามนโยบายที่ร้านแจ้ง" — ร้านเป็นผู้ตัดสินและคืนเงินเอง แอปไม่หัก/คืนเงิน
 */

/** ถือว่าอาจจองไว้แล้ว: ดูช่องทางจองแล้ว หรือร้านยืนยันแล้ว */
export const isBooked = (it: PlanItem) => it.booking !== "none";

/** ชั่วโมงก่อนเริ่มกิจกรรม (เวลา Asia/Bangkok) */
export function hoursUntil(date: string, startMin: number, now = new Date()) {
  const t = new Date(`${date}T${hhmm(startMin)}:00+07:00`).getTime();
  return (t - now.getTime()) / 3_600_000;
}

export interface ChangeImpact {
  kind: ChangeKind;
  activity: Activity;
  policy: ChangePolicy | null;
  hoursLeft: number;
  beforeCutoff: boolean | null; // null = ไม่มีนโยบาย
  costBefore: { min: number; max: number } | null; // null = ไม่ทราบราคา
  costAfter: { min: number; max: number } | null;
  /** ยอดส่วนที่ลด/ยกเลิก (ก่อนคิดเปอร์เซ็นต์คืน) */
  affected: { min: number; max: number } | null;
  refundPct: number | null;
  refundEstimate: { min: number; max: number } | null;
  belowMinimum: boolean;
  perGroupPrice: boolean;
  notes: string[];
}

export function assessChange(
  plan: Pick<Plan, "input">,
  entry: Pick<TimelineEntry, "activity" | "start">,
  kind: ChangeKind,
  toPeople: number,
  now = new Date(),
): ChangeImpact {
  const a = entry.activity;
  const from = plan.input.people;
  const to = kind === "cancel" ? 0 : kind === "reschedule" ? from : toPeople;
  const policy = a.changePolicy ?? null;
  const hoursLeft = hoursUntil(plan.input.date, entry.start, now);
  const beforeCutoff = policy ? hoursLeft >= policy.cutoffHours : null;
  const c0 = activityCost(a, from);
  const c1 = to > 0 ? activityCost(a, to) : { min: 0, max: 0, unknown: false };
  const known = !c0.unknown && !c1.unknown;
  const costBefore = known ? { min: c0.min ?? 0, max: c0.max ?? 0 } : null;
  const costAfter = known ? { min: c1.min ?? 0, max: c1.max ?? 0 } : null;
  const affected = costBefore && costAfter ? { min: costBefore.min - costAfter.min, max: costBefore.max - costAfter.max } : null;
  const perGroupPrice = a.price.kind !== "ask" && a.price.unit === "group";
  const refundPct = kind === "reschedule" || !policy ? null : beforeCutoff ? policy.refundBeforePct : policy.refundAfterPct;
  const refundEstimate =
    affected && refundPct !== null ? { min: Math.round((affected.min * refundPct) / 100), max: Math.round((affected.max * refundPct) / 100) } : null;
  const belowMinimum = kind === "reduce_people" && to > 0 && to < a.groupMin;

  const notes: string[] = [];
  if (!policy) notes.push("ร้านยังไม่ได้แจ้งนโยบายเปลี่ยนแปลงการจอง — ต้องสอบถามร้านโดยตรง");
  else if (!policy.bookingRequired) notes.push("กิจกรรมนี้ไม่ต้องจองล่วงหน้า ปรับในแผนได้เลย ไม่ต้องแจ้งร้าน");
  if (kind === "reduce_people" && perGroupPrice) notes.push("ราคาต่อกลุ่ม ยอดเท่าเดิมแม้คนลดลง");
  if (belowMinimum) notes.push(`เหลือ ${to} คน ต่ำกว่าขั้นต่ำ ${a.groupMin} คน — ${policy?.belowMinimum || "ต้องสอบถามร้านว่าจะเปิดรอบไหม"}`);
  if (kind === "reduce_people" && policy?.substituteAllowed) notes.push("ร้านให้คนอื่นมาแทนได้ — ถ้าหาคนแทนได้ ไม่ต้องลดจำนวน");
  if (kind === "reschedule" && policy) notes.push(`เงื่อนไขเลื่อนรอบ: ${policy.reschedule}`);
  if (a.price.kind === "ask") notes.push("ราคาไม่ทราบ ประเมินยอดคืนไม่ได้");
  return { kind, activity: a, policy, hoursLeft, beforeCutoff, costBefore, costAfter, affected, refundPct, refundEstimate, belowMinimum, perGroupPrice, notes };
}

const KIND_TEXT: Record<ChangeKind, string> = {
  reduce_people: "ขอเปลี่ยนจำนวนผู้เข้าร่วม",
  cancel: "ขอยกเลิกการจอง",
  reschedule: "ขอเลื่อนรอบ",
};

/** ข้อความสำหรับส่งร้าน (ผู้ใช้คัดลอกไปส่งผ่านช่องทางของร้านเอง) */
export function changeMessage(plan: Pick<Plan, "input">, entry: Pick<TimelineEntry, "activity" | "start">, kind: ChangeKind, toPeople: number, note = "") {
  const a = entry.activity;
  const lines = [
    `สวัสดีค่ะ/ครับ ${KIND_TEXT[kind]}`,
    `กิจกรรม: ${tx(a.name)}`,
    `วันที่: ${dateThai(plan.input.date)} รอบ ${hhmm(entry.start)}`,
  ];
  if (kind === "reduce_people") lines.push(`จำนวนคน: จาก ${plan.input.people} คน เหลือ ${toPeople} คน`);
  else lines.push(`จำนวนคนที่จองไว้: ${plan.input.people} คน`);
  if (kind === "reschedule") lines.push("รบกวนแจ้งรอบที่ว่างให้เลือกด้วยค่ะ/ครับ");
  if (note.trim()) lines.push(`หมายเหตุ: ${note.trim()}`);
  lines.push("รบกวนแจ้งเงื่อนไขเรื่องเงินคืนหรือค่าใช้จ่ายตามนโยบายของร้านด้วยค่ะ/ครับ ขอบคุณค่ะ/ครับ");
  return lines.join("\n");
}

export const CHANGE_STATUS_LABEL: Record<string, string> = {
  draft: "ร่างคำขอ ยังไม่ได้แจ้งร้าน",
  sent: "แจ้งร้านแล้ว · รอร้านตอบ",
  confirmed_demo: "ร้านยืนยันการเปลี่ยน (จำลอง)",
};

export const rangeText = (r: { min: number; max: number } | null) =>
  !r ? "ไม่ทราบ" : r.min === r.max ? baht(r.min) : `${baht(r.min)}–${baht(r.max)}`;

export const activityOf = (it: PlanItem) => activityById(it.activityId);
