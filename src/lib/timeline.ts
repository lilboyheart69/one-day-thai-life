import { isWalkIn } from "./booking";
import { activityById } from "@/data/activities";
import { nodeById } from "@/data/places";
import { baht, hhmm, tx, weekday } from "./format";
import { getLeg, legCostTotal, LEG_MODE_LABEL } from "./travel";
import type {
  Activity,
  BudgetSummary,
  CostLine,
  Leg,
  Plan,
  PlanItem,
  Timeline,
  TimelineEntry,
  TripInput,
  Warning,
} from "./types";

export function activityCost(a: Activity, people: number): CostLine {
  const label = tx(a.name);
  const p = a.price;
  if (p.kind === "ask") return { label, min: null, max: null, unknown: true, note: "สอบถามราคา" };
  const mult = p.unit === "person" ? people : 1;
  const unitNote = p.unit === "person" ? `ต่อคน × ${people} คน` : "ราคาต่อกลุ่ม";
  if (p.kind === "fixed") return { label, min: p.amount * mult, max: p.amount * mult, unknown: false, note: unitNote };
  if (p.kind === "from")
    return { label, min: p.amount * mult, max: p.amount * mult, unknown: false, openEnded: true, note: `ราคาเริ่มต้น ${unitNote} · ยอดจริงอาจสูงกว่า` };
  return { label, min: p.min * mult, max: p.max * mult, unknown: false, note: `ช่วงราคา ${unitNote}` };
}

/** ช่วงเวลาที่เริ่มกิจกรรมได้ตามตาราง ตั้งแต่ earliest */
export function nextStart(a: Activity, earliest: number): number | null {
  const s = a.schedule;
  if (s.type === "ask") return earliest;
  if (s.type === "slots") {
    const found = s.slots.find((t) => t >= earliest);
    return found ?? null;
  }
  const start = Math.max(earliest, s.open);
  return start + a.durationMin <= s.close ? start : null;
}

const range = (a: number, b: number) => (a === b ? baht(a) : `${baht(a)}–${b.toLocaleString("en-US")}`);

/**
 * สรุปงบแบบใช้ตัดสินใจได้ — บอกยอดที่ควรเตรียมต่อคนเสมอ
 * แม้ยังมีบางรายการไม่ทราบราคา (บอกชัดว่าไม่รวมอะไร ไม่นับเป็นศูนย์)
 */
export function budgetHeadline(b: BudgetSummary, input: TripInput): string {
  const per = `${range(b.perPersonMin, b.perPersonMax)}/คน`;
  if (b.status === "over") return `เกินงบ: ขั้นต่ำ ${baht(b.knownMin)} มากกว่างบ ${baht(input.budget)}`;
  if (b.status === "within") return `อยู่ในงบ · เตรียมประมาณ ${per}`;
  const parts: string[] = [`เตรียมประมาณ ${per}`];
  if (b.unknownCount > 0) parts.push(`ไม่รวม ${b.unknownLabels.map(shortLabel).join(", ")} (ต้องถามราคา)`);
  if (b.knownMax > input.budget) parts.push(`ถ้าเลือกตัวแพงสุดอาจเกินงบ ${baht(b.knownMax - input.budget)}`);
  return parts.join(" · ");
}

/** ตัดชื่อยาวให้อ่านง่ายในบรรทัดสรุป */
function shortLabel(l: string): string {
  return l.length > 22 ? `${l.slice(0, 20)}…` : l;
}

export function summarizeBudget(lines: CostLine[], input: TripInput): BudgetSummary {
  let knownMin = 0;
  let knownMax = 0;
  const unknownLabels: string[] = [];
  let openEnded = false;
  for (const l of lines) {
    if (l.openEnded) openEnded = true;
    if (l.unknown) unknownLabels.push(l.label);
    else {
      knownMin += l.min ?? 0;
      knownMax += l.max ?? 0;
    }
  }
  let status: BudgetSummary["status"];
  if (knownMin > input.budget) status = "over";
  else if (unknownLabels.length === 0 && !openEnded && knownMax <= input.budget) status = "within";
  else status = "undetermined";
  const p = Math.max(1, input.people);
  return {
    lines,
    knownMin,
    knownMax,
    unknownCount: unknownLabels.length,
    unknownLabels,
    status,
    remainingMin: status === "within" ? input.budget - knownMax : null,
    perPersonMin: Math.round(knownMin / p),
    perPersonMax: Math.round(knownMax / p),
  };
}

function legLine(leg: Leg, people: number, toLabel: string): CostLine {
  const total = legCostTotal(leg, people);
  return {
    label: `เดินทาง (${LEG_MODE_LABEL[leg.mode]}) → ${toLabel}`,
    min: total,
    max: total,
    unknown: false,
    note: leg.estimated ? "ค่าประมาณจำลอง" : leg.costUnit === "person" ? `ต่อคน × ${people}` : "ต่อกลุ่ม",
  };
}

/** คำนวณไทม์ไลน์ทั้งเส้นทาง พร้อมคำเตือนตรงกิจกรรม และงบรวม */
export function computeTimeline(plan: Pick<Plan, "input" | "items" | "returnBufferAdjust">): Timeline {
  const { input } = plan;
  const entries: TimelineEntry[] = [];
  const lines: CostLine[] = [];
  const warnings: Warning[] = [];
  let cursorNode = input.startPoint;
  let cursor = input.start;
  let travelMin = 0;
  let bufferMin = 0;
  const day = weekday(input.date);

  plan.items.forEach((item: PlanItem, i) => {
    const a = activityById(item.activityId);
    if (!a) return;
    const leg = getLeg(cursorNode, a.node, input.mode, input.lowWalk);
    const buffer = Math.max(0, leg.buffer + (item.bufferAdjust ?? 0));
    const legUsed: Leg = { ...leg, buffer };
    const legStart = cursor;
    const arrive = legStart + leg.minutes + buffer;
    travelMin += leg.minutes;
    bufferMin += buffer;
    const w: Warning[] = [];

    let start: number;
    if (item.pinnedStart !== undefined) {
      start = Math.max(arrive, item.pinnedStart);
      if (item.pinnedStart < arrive) {
        w.push({
          level: "error",
          code: "slot_missed",
          message: `ไปไม่ทันเวลา ${hhmm(item.pinnedStart)} (ถึงประมาณ ${hhmm(arrive)})`,
          itemIndex: i,
        });
      }
      if (a.schedule.type === "slots" && !a.schedule.slots.includes(item.pinnedStart)) {
        w.push({ level: "error", code: "slot_missed", message: `ไม่มีรอบเวลา ${hhmm(item.pinnedStart)}`, itemIndex: i });
      }
      if (a.schedule.type === "open" && (start < a.schedule.open || start + a.durationMin > a.schedule.close)) {
        w.push({
          level: "error",
          code: "closed",
          message: `อยู่นอกเวลาเปิด ${hhmm(a.schedule.open)}–${hhmm(a.schedule.close)}`,
          itemIndex: i,
        });
      }
    } else {
      const ns = nextStart(a, arrive);
      if (ns === null) {
        start = arrive;
        w.push({
          level: "error",
          code: a.schedule.type === "slots" ? "slot_missed" : "closed",
          message:
            a.schedule.type === "slots"
              ? `ไม่มีรอบหลัง ${hhmm(arrive)} (รอบ: ${a.schedule.slots.map(hhmm).join(", ")})`
              : a.schedule.type === "open"
                ? `ปิด ${hhmm(a.schedule.close)} ทำกิจกรรมไม่ครบ ${a.durationMin} นาที`
                : "ไม่ทราบรอบ",
          itemIndex: i,
        });
      } else start = ns;
    }
    const wait = Math.max(0, start - arrive);
    if (wait >= 20) w.push({ level: "info", code: "wait", message: `รอเริ่มประมาณ ${wait} นาที`, itemIndex: i });
    const end = start + a.durationMin;

    if (a.located === false)
      w.push({ level: "error", code: "no_location", message: "ยังไม่ยืนยันที่ตั้ง จัดเวลาเดินทางไม่ได้", itemIndex: i });
    if (a.schedule.type === "ask")
      w.push({ level: "warn", code: "schedule_ask", message: "ต้องจองรอบกับผู้จัด เวลาในแผนเป็นค่าที่ระบบสมมติ", itemIndex: i });
    if (a.hoursEstimated)
      w.push({ level: "info", code: "hours_estimated", message: "เวลาเปิดยังไม่ยืนยัน ตรวจกับสถานที่ก่อนไป", itemIndex: i });
    if (a.durationEstimated)
      w.push({ level: "info", code: "duration_estimated", message: `ผู้จัดไม่ระบุระยะเวลา ใช้ประมาณ ${a.durationMin} นาที`, itemIndex: i });
    if (!a.schedule.days.includes(day))
      w.push({ level: "error", code: "day_closed", message: "ไม่เปิดในวันที่เลือก", itemIndex: i });
    if (item.cancelledByOrganizer)
      w.push({ level: "error", code: "cancelled", message: "ผู้จัดยกเลิกรอบนี้ (จำลอง)", itemIndex: i });
    if (a.slotStatus === "full_or_closed")
      w.push({ level: "error", code: "slot_full", message: "รอบเต็มหรือปิดรับ", itemIndex: i });
    else if (a.slotStatus === "unconfirmed" && item.booking !== "confirmed_demo" && !isWalkIn(a))
      w.push({ level: "warn", code: "slot_pending", message: "รอบรอยืนยันจากผู้จัด", itemIndex: i });
    if (input.people < a.groupMin)
      w.push({
        level: "error",
        code: "group_too_small",
        message: `ขนาดกลุ่มไม่พอ ต้องมีอย่างน้อย ${a.groupMin} คน`,
        itemIndex: i,
      });
    if (input.people > a.groupMax)
      w.push({ level: "error", code: "group_too_large", message: `รับได้สูงสุด ${a.groupMax} คน`, itemIndex: i });
    if (a.price.kind === "ask")
      w.push({ level: "warn", code: "price_unknown", message: isWalkIn(a) ? "ราคาไม่ทราบ ถามที่ร้านได้" : "ราคาไม่ทราบ ต้องสอบถามผู้จัด", itemIndex: i });
    if (input.indoorOnly && a.indoor !== "indoor")
      w.push({
        level: "warn",
        code: "outdoor",
        message: a.indoor === "mixed" ? "มีส่วนกลางแจ้ง (คุณเลือกในร่มเท่านั้น)" : "กลางแจ้ง (คุณเลือกในร่มเท่านั้น)",
        itemIndex: i,
      });

    const legL = legLine(legUsed, input.people, tx(a.name));
    if (legL.min) lines.push(legL);
    const cost = activityCost(a, input.people);
    lines.push(cost);

    entries.push({ item, activity: a, legBefore: legUsed, legStart, arrive, start, end, wait, cost, warnings: w });
    warnings.push(...w);
    cursor = end;
    cursorNode = a.node;
  });

  let returnLeg: Leg | null = null;
  let returnStart: number | null = null;
  if (input.endPoint && entries.length) {
    const leg = getLeg(cursorNode, input.endPoint, input.mode, input.lowWalk);
    returnLeg = { ...leg, buffer: Math.max(0, leg.buffer + (plan.returnBufferAdjust ?? 0)) };
    returnStart = cursor;
    cursor += returnLeg.minutes + returnLeg.buffer;
    travelMin += returnLeg.minutes;
    bufferMin += returnLeg.buffer;
    const l = legLine(returnLeg, input.people, nodeById(input.endPoint)?.name.th ?? "จุดสิ้นสุด");
    if (l.min) lines.push(l);
  }

  if (cursor > input.end)
    warnings.push({
      level: "error",
      code: "over_window",
      message: `แผนจบ ${hhmm(cursor)} เกินเวลาที่ตั้งไว้ ${hhmm(input.end)}`,
    });

  const budget = summarizeBudget(lines, input);
  if (budget.status === "over")
    warnings.push({
      level: "error",
      code: "budget_over",
      message: `งบเกิน: ยอดขั้นต่ำ ${baht(budget.knownMin)} มากกว่างบ ${baht(input.budget)}`,
    });
  else if (budget.status === "undetermined")
    warnings.push({ level: "warn", code: "budget_unknown", message: budgetHeadline(budget, input) });

  return { entries, returnLeg, returnStart, finish: cursor, travelMin, bufferMin, budget, warnings };
}

export const hasErrors = (t: Timeline) => t.warnings.some((w) => w.level === "error");
