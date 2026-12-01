import { ACTIVITIES, activityById } from "@/data/activities";
import { CLUSTERS, nodeById } from "@/data/places";
import { CATEGORY_META, hhmm, priceText, pricePerPersonMin, tx, weekday } from "./format";
import { computeTimeline, hasErrors, nextStart } from "./timeline";
import { distanceKm } from "./travel";
import type { Activity, CategoryId, ClusterId, Plan, PlanItem, Timeline, TripInput } from "./types";

/**
 * Rule-based engine
 * 1) คัดเงื่อนไขบังคับ (วัน รอบ/เวลาเปิด จำนวนคน ในร่มเท่านั้น งบ สถานะรอบ คลัสเตอร์)
 * 2) จัดอันดับด้วยน้ำหนักตั้งต้นที่ปรับได้ รวม 100
 * 3) ลองเรียงลำดับกิจกรรมทั้งเส้นทาง แล้วเลือกแผนที่ผ่านทุกเงื่อนไขและคะแนนสูงสุด
 */
export const DEFAULT_WEIGHTS = { interest: 35, budget: 25, time: 20, distance: 15, other: 5 } as const;
export type Weights = { interest: number; budget: number; time: number; distance: number; other: number };

export type FilterReason =
  | "day_closed"
  | "slot_full"
  | "indoor_only"
  | "group_size"
  | "over_budget"
  | "no_time"
  | "cluster"
  | "district"
  | "no_location"
  | "schedule_unknown";

export const FILTER_LABEL: Record<FilterReason, string> = {
  day_closed: "ไม่เปิดในวันที่เลือก",
  slot_full: "รอบเต็มหรือปิดรับ",
  indoor_only: "ไม่ใช่กิจกรรมในร่มทั้งหมด",
  group_size: "จำนวนคนไม่อยู่ในช่วงที่รับได้",
  over_budget: "ราคาเกินงบรวม",
  no_time: "ไม่มีรอบหรือเวลาเปิดในช่วงเวลาของคุณ",
  cluster: "อยู่นอกพื้นที่ที่เลือก",
  district: "อยู่นอกเขตที่เลือก",
  no_location: "ยังไม่ยืนยันที่ตั้ง",
  schedule_unknown: "ต้องจองรอบกับผู้จัดก่อน (ไม่ทราบเวลา)",
};

const isMeal = (a: Activity) => a.tags.includes("meal");
const isCafe = (a: Activity) => a.categories.includes("cafe");

export function hardFilter(a: Activity, input: TripInput): FilterReason | null {
  if (input.clusterPref !== "any" && a.cluster !== input.clusterPref) return "cluster";
  if (input.districtPref && input.districtPref !== "any" && a.district !== input.districtPref) return "district";
  if (a.located === false) return "no_location";
  if (!a.schedule.days.includes(weekday(input.date))) return "day_closed";
  if (a.slotStatus === "full_or_closed") return "slot_full";
  if (input.indoorOnly && a.indoor !== "indoor") return "indoor_only";
  if (input.people < a.groupMin || input.people > a.groupMax) return "group_size";
  const pp = pricePerPersonMin(a.price, input.people);
  if (pp !== null && pp * input.people > input.budget) return "over_budget";
  const s = a.schedule;
  if (s.type === "ask") return "schedule_unknown";
  const fits =
    s.type === "slots"
      ? s.slots.some((t) => t >= input.start && t + a.durationMin <= input.end)
      : Math.max(s.open, input.start) + a.durationMin <= Math.min(s.close, input.end);
  if (!fits) return "no_time";
  return null;
}

/**
 * ช่วงเวลาที่กิจกรรมทำได้ (from–to) และช่วงเวลาทริปที่ครอบกิจกรรมนั้น (start–end: เผื่อเดินทางก่อน 1 ชม. หลัง 30 นาที
 * ปัดครึ่งชั่วโมง อยู่ในช่วง 06:00–23:00 ที่ตัวเลือกเวลาของ wizard รองรับ) — null ถ้าไม่ทราบเวลา
 */
export function activityWindow(a: Activity) {
  const s = a.schedule;
  if (s.type === "ask") return null;
  const from = s.type === "slots" ? Math.min(...s.slots) : s.open;
  const to = s.type === "slots" ? Math.max(...s.slots) + a.durationMin : s.close;
  return {
    from,
    to,
    start: Math.max(6 * 60, Math.floor((from - 60) / 30) * 30),
    end: Math.min(23 * 60, Math.ceil((to + 30) / 30) * 30),
  };
}

export interface Scored {
  activity: Activity;
  score: number;
  parts: Record<keyof Weights, number>;
  reasons: string[];
}

export function scoreActivity(a: Activity, input: TripInput, w: Weights = DEFAULT_WEIGHTS): Scored {
  const reasons: string[] = [];
  const matched = a.categories.filter((c) => input.interests.includes(c));
  let interest = 0;
  if (matched.length) {
    interest = w.interest;
    reasons.push(`ตรงความสนใจ: ${matched.map((c) => CATEGORY_META[c].label).join(", ")}`);
  } else if (input.requireCafe && isCafe(a)) {
    interest = w.interest;
    reasons.push("ตรงเงื่อนไข “ต้องมีคาเฟ่”");
  } else if (input.includeLunch && isMeal(a)) {
    interest = w.interest * 0.8;
    reasons.push("เป็นมื้อกลางวันในแผน");
  } else if (input.interests.length === 0) interest = w.interest * 0.5;

  const pp = pricePerPersonMin(a.price, input.people);
  const perPersonBudget = input.budget / Math.max(1, input.people);
  let budget: number;
  if (pp === null) {
    budget = w.budget * 0.3;
    reasons.push("ราคาต้องสอบถามผู้จัด");
  } else {
    budget = w.budget * Math.max(0, Math.min(1, 1 - pp / perPersonBudget));
    reasons.push(`${priceText(a.price)} จากงบ ${Math.round(perPersonBudget).toLocaleString("en-US")} บาท/คน`);
  }

  const s = a.schedule;
  let time = 0;
  if (s.type === "slots") {
    const inWin = s.slots.filter((t) => t >= input.start && t + a.durationMin <= input.end);
    time = inWin.length ? w.time : 0;
    if (inWin.length) reasons.push(`มีรอบ ${inWin.map(hhmm).join(", ")} ในช่วงเวลาของคุณ`);
  } else if (s.type === "ask") {
    time = w.time * 0.3;
    reasons.push("ต้องจองรอบกับผู้จัด");
  } else {
    const open = Math.min(s.close, input.end) - Math.max(s.open, input.start);
    time = w.time * Math.max(0, Math.min(1, open / (a.durationMin * 2)));
    reasons.push(`เปิด ${hhmm(s.open)}–${hhmm(s.close)}`);
  }

  const d = distanceKm(input.startPoint, a.node);
  const distance = w.distance * Math.max(0, Math.min(1, 1 - d / 5));
  reasons.push(`ห่างจุดเริ่มต้นประมาณ ${d.toFixed(1)} กม. (แผนผังจำลอง)`);

  let other = 0;
  if (input.photo && a.tags.includes("photo")) {
    other += w.other * 0.5;
    reasons.push("มีมุมถ่ายรูป");
  }
  if (input.indoorOnly && a.indoor === "indoor") {
    other += w.other * 0.3;
    reasons.push("ในร่มทั้งหมด");
  }
  if (input.lowWalk && a.tags.includes("lowWalk")) {
    other += w.other * 0.2;
    reasons.push("ไม่ต้องเดินมาก");
  }

  const parts = { interest, budget, time, distance, other };
  const score = Object.values(parts).reduce((x, y) => x + y, 0);
  return { activity: a, score, parts, reasons };
}

export interface Diagnosis {
  removed: { reason: FilterReason; count: number; label: string }[];
  blockers: string[];
  suggestions: { id: string; label: string; detail: string; patch: Partial<TripInput>; relaxesHard: boolean }[];
}

export interface GenerateResult {
  plan: Pick<Plan, "input" | "items"> | null;
  timeline: Timeline | null;
  candidates: Scored[];
  diagnosis: Diagnosis;
}

function lunchWindowCovered(input: TripInput) {
  return input.includeLunch && input.start <= 11 * 60 + 30 && input.end >= 13 * 60 + 30;
}

/** สร้างแผนจากเงื่อนไข — mustInclude ใช้เก็บรายการที่ยืนยันแล้วไว้ */
export type Feasible = { items: PlanItem[]; timeline: Timeline; value: number; key: string };

export function generatePlan(
  input: TripInput,
  opts: { mustInclude?: PlanItem[]; exclude?: string[]; weights?: Weights; collect?: Feasible[] } = {},
): GenerateResult {
  const removedCount = new Map<FilterReason, number>();
  const candidates: Scored[] = [];
  const must = opts.mustInclude ?? [];
  for (const a of ACTIVITIES) {
    if (opts.exclude?.includes(a.id)) continue;
    const r = hardFilter(a, input);
    if (r && !must.some((m) => m.activityId === a.id)) {
      removedCount.set(r, (removedCount.get(r) ?? 0) + 1);
      continue;
    }
    candidates.push(scoreActivity(a, input, opts.weights));
  }
  candidates.sort((x, y) => y.score - x.score || x.activity.id.localeCompare(y.activity.id));

  const needLunch = lunchWindowCovered(input);
  const interestCats: CategoryId[] = input.interests.filter((c) => c !== "cafe");
  const clusters: ClusterId[] =
    input.clusterPref !== "any" ? [input.clusterPref] : CLUSTERS.map((c) => c.id);

  type Best = { items: PlanItem[]; timeline: Timeline; value: number; key: string };
  let best: Best | null = null;
  const blockerCounts = new Map<string, number>();
  const block = (m: string) => blockerCounts.set(m, (blockerCounts.get(m) ?? 0) + 1);

  for (let L = Math.max(1, Math.min(5, input.pace)); L >= 1 && !best; L--) {
    for (const cl of clusters) {
      const pool = candidates.filter((c) => c.activity.cluster === cl).slice(0, 9);
      if (must.some((m) => !pool.some((p) => p.activity.id === m.activityId))) {
        // เติมรายการที่ต้องเก็บไว้เข้าไปใน pool
        for (const m of must) {
          const s = candidates.find((c) => c.activity.id === m.activityId);
          if (s && !pool.includes(s)) pool.push(s);
        }
      }
      if (pool.length < L) continue;
      const seq: Scored[] = [];
      const used = new Set<number>();
      const walk = () => {
        if (seq.length === L) {
          const acts = seq.map((s) => s.activity);
          if (acts.filter(isMeal).length > 1) return;
          if (acts.filter(isCafe).length > 1) return;
          if (input.requireCafe && !acts.some(isCafe)) return block("ต้องมีคาเฟ่");
          if (needLunch && L >= 2 && !acts.some(isMeal)) return block("ต้องมีมื้อกลางวัน");
          if (interestCats.length && !acts.some((a) => a.categories.some((c) => interestCats.includes(c))))
            return block("ต้องมีกิจกรรมตามความสนใจ");
          if (must.some((m) => !acts.some((a) => a.id === m.activityId))) return;
          const items: PlanItem[] = seq.map((s) => {
            const keep = must.find((m) => m.activityId === s.activity.id);
            return keep ? { ...keep } : { activityId: s.activity.id, booking: "none", reasons: s.reasons };
          });
          const tl = computeTimeline({ input, items });
          if (hasErrors(tl)) {
            const e = tl.warnings.find((w) => w.level === "error");
            if (e) block(e.code);
            return;
          }
          if (needLunch) {
            const meal = tl.entries.find((e) => isMeal(e.activity));
            if (meal && (meal.start < 11 * 60 || meal.start > 13 * 60 + 30)) return block("มื้อกลางวันไม่อยู่ในช่วง 11:00–13:30");
          }
          const idle = tl.entries.reduce((s, e) => s + e.wait, 0);
          const cost = tl.budget.knownMax;
          // มื้อกลางวันควรใกล้ 12:00
          const meal = tl.entries.find((e) => isMeal(e.activity));
          const mealPenalty = meal ? Math.abs(meal.start - 12 * 60) * 0.05 : 0;
          const value =
            seq.reduce((s, x) => s + x.score, 0) -
            mealPenalty -
            idle * 0.3 -
            tl.travelMin * 0.25 -
            (cost / Math.max(1, input.budget)) * 10;
          const key = items.map((i) => i.activityId).join(">");
          opts.collect?.push({ items, timeline: tl, value, key });
          if (!best || value > best.value + 1e-9 || (Math.abs(value - best.value) < 1e-9 && key < best.key))
            best = { items, timeline: tl, value, key };
          return;
        }
        for (let i = 0; i < pool.length; i++) {
          if (used.has(i)) continue;
          used.add(i);
          seq.push(pool[i]);
          walk();
          seq.pop();
          used.delete(i);
        }
      };
      walk();
    }
  }

  const diagnosis: Diagnosis = {
    removed: [...removedCount.entries()].map(([reason, count]) => ({ reason, count, label: FILTER_LABEL[reason] })),
    blockers: [...blockerCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([m]) => blockerLabel(m)),
    suggestions: [],
  };

  const found = best as Best | null;
  if (!found) {
    diagnosis.suggestions = buildSuggestions(input, removedCount, must.flatMap((m) => activityById(m.activityId) ?? []));
    return { plan: null, timeline: null, candidates, diagnosis };
  }
  return { plan: { input, items: found.items }, timeline: found.timeline, candidates, diagnosis };
}

function blockerLabel(code: string) {
  const map: Record<string, string> = {
    over_window: "ทำกิจกรรมและเดินทางไม่ทันภายในเวลาที่ตั้งไว้",
    budget_over: "รวมค่ากิจกรรมและค่าเดินทางแล้วเกินงบ",
    slot_missed: "เดินทางไปไม่ทันรอบของกิจกรรม",
    closed: "เวลาเปิดไม่พอสำหรับกิจกรรม",
    group_too_small: "จำนวนคนน้อยกว่าขั้นต่ำของกิจกรรม",
  };
  return map[code] ?? code;
}

function buildSuggestions(input: TripInput, removed: Map<FilterReason, number>, musts: Activity[]): Diagnosis["suggestions"] {
  const s: Diagnosis["suggestions"] = [];
  // กิจกรรมที่ต้องมีแต่อยู่นอกช่วงเวลาทริป (เช่น ปั่นกลางคืน 19:30–22:30) → เสนอช่วงเวลาที่ตรงกับกิจกรรมทีเดียว ไม่ให้ขยายทีละชั่วโมง
  for (const a of musts) {
    const w = hardFilter(a, input) === "no_time" ? activityWindow(a) : null;
    if (!w) continue;
    s.push({
      id: "must-window",
      label: `ปรับเวลาเป็น ${hhmm(w.start)}–${hhmm(w.end)}`,
      detail: `${tx(a.name)} ทำได้ช่วง ${hhmm(w.from)}–${hhmm(w.to)}`,
      patch: { start: w.start, end: w.end },
      relaxesHard: false,
    });
    break;
  }
  if (input.pace > 2)
    s.push({ id: "pace", label: `ลดเหลือ ${input.pace - 1} กิจกรรม`, detail: "เวลาและงบเหลือมากขึ้น", patch: { pace: input.pace - 1 }, relaxesHard: false });
  if (input.end < 23 * 60)
    s.push({ id: "time", label: `ขยายเวลาถึง ${hhmm(Math.min(23 * 60, input.end + 60))}`, detail: "เพิ่มช่วงเวลา 1 ชั่วโมง", patch: { end: Math.min(23 * 60, input.end + 60) }, relaxesHard: false });
  if (input.districtPref && input.districtPref !== "any")
    s.push({ id: "district", label: "ให้ระบบเลือกเขตเอง", detail: `ขยายจากเขต${input.districtPref} ไปทุกเขตที่มีข้อมูล`, patch: { districtPref: "any" }, relaxesHard: false });
  if (input.clusterPref !== "any")
    s.push({ id: "cluster", label: "ให้ระบบเลือกย่านเอง", detail: "เปิดให้ใช้ทุกคลัสเตอร์", patch: { clusterPref: "any" }, relaxesHard: false });
  s.push({ id: "budget", label: `เพิ่มงบเป็น ฿${(input.budget + 500).toLocaleString("en-US")}`, detail: "ผ่อนเงื่อนไขงบ — ต้องยืนยันเอง", patch: { budget: input.budget + 500 }, relaxesHard: true });
  if (input.indoorOnly && (removed.get("indoor_only") ?? 0) > 0)
    s.push({ id: "indoor", label: "ยอมรับกิจกรรมที่มีส่วนกลางแจ้ง", detail: "ผ่อนเงื่อนไข “ในร่มเท่านั้น” — ต้องยืนยันเอง", patch: { indoorOnly: false }, relaxesHard: true });
  if (input.requireCafe)
    s.push({ id: "cafe", label: "ไม่บังคับคาเฟ่", detail: "ผ่อนเงื่อนไข “ต้องมีคาเฟ่” — ต้องยืนยันเอง", patch: { requireCafe: false }, relaxesHard: true });
  if (input.includeLunch)
    s.push({ id: "lunch", label: "ไม่ต้องจัดมื้อกลางวัน", detail: "จัดมื้อเองนอกแผน", patch: { includeLunch: false }, relaxesHard: false });
  return s;
}

export interface Alternative {
  activity: Activity;
  items: PlanItem[];
  timeline: Timeline;
  deltaCost: number; // ยอดขั้นต่ำเปลี่ยนเท่าไร
  deltaFinish: number; // นาที
  deltaTravel: number; // นาที
  startShift: number; // เวลาเริ่มกิจกรรมที่แทนเทียบเดิม
  reasons: string[];
  ok: boolean;
}

/**
 * หาทางเลือกแทนกิจกรรมลำดับ index — ใช้ทั้ง “สลับกิจกรรม” และ “ผู้จัดยกเลิก”
 * รายการที่ยืนยันแล้วจะถูกตรึงเวลาเดิมไว้
 */
export function findAlternatives(
  plan: Pick<Plan, "input" | "items" | "returnBufferAdjust">,
  index: number,
  opts: { sameRole?: boolean; limit?: number; excludeIds?: string[] } = {},
): Alternative[] {
  const base = computeTimeline(plan);
  const old = base.entries[index];
  if (!old) return [];
  const inPlan = new Set(plan.items.map((i) => i.activityId));
  const role = (a: Activity) => (isMeal(a) ? "meal" : isCafe(a) ? "cafe" : "activity");
  const oldRole = role(old.activity);
  const out: Alternative[] = [];
  for (const a of ACTIVITIES) {
    if (inPlan.has(a.id) || opts.excludeIds?.includes(a.id)) continue;
    if (hardFilter(a, plan.input)) continue;
    if (opts.sameRole !== false && role(a) !== oldRole) continue;
    const items = plan.items.map((it, i) => {
      if (i === index) return { activityId: a.id, booking: "none" as const };
      if (it.booking === "confirmed_demo") return { ...it, pinnedStart: base.entries[i]?.start };
      return { ...it };
    });
    const tl = computeTimeline({ ...plan, items });
    const sc = scoreActivity(a, plan.input);
    const sharesCat = a.categories.some((c) => old.activity.categories.includes(c));
    const errs = tl.warnings.filter((w) => w.level === "error");
    const newEntry = tl.entries[index];
    out.push({
      activity: a,
      items: items.map((it, i) => (i === index ? { ...it, reasons: sc.reasons } : it)),
      timeline: tl,
      deltaCost: tl.budget.knownMin - base.budget.knownMin,
      deltaFinish: tl.finish - base.finish,
      deltaTravel: tl.travelMin + tl.bufferMin - (base.travelMin + base.bufferMin),
      startShift: (newEntry?.start ?? 0) - old.start,
      reasons: [sharesCat ? "หมวดเดียวกับรายการเดิม" : "", ...sc.reasons].filter(Boolean),
      ok: errs.length === 0,
    });
  }
  out.sort(
    (x, y) =>
      Number(y.ok) - Number(x.ok) ||
      Number(y.activity.categories.some((c) => old.activity.categories.includes(c))) -
        Number(x.activity.categories.some((c) => old.activity.categories.includes(c))) ||
      Math.abs(x.startShift) - Math.abs(y.startShift) ||
      x.deltaCost - y.deltaCost ||
      x.activity.id.localeCompare(y.activity.id),
  );
  return out.slice(0, opts.limit ?? 4);
}

/** หาตำแหน่งแทรกที่ดีที่สุดเมื่อผู้ใช้เพิ่มกิจกรรมเข้าแผน */
export function bestInsert(plan: Pick<Plan, "input" | "items">, activityId: string): PlanItem[] {
  const a = activityById(activityId);
  if (!a) return plan.items;
  let bestItems: PlanItem[] | null = null;
  let bestErr = Infinity;
  let bestFinish = Infinity;
  for (let pos = 0; pos <= plan.items.length; pos++) {
    const items = [...plan.items];
    items.splice(pos, 0, { activityId, booking: "none", reasons: scoreActivity(a, plan.input).reasons });
    const tl = computeTimeline({ ...plan, items });
    const errs = tl.warnings.filter((w) => w.level === "error").length;
    if (errs < bestErr || (errs === bestErr && tl.finish < bestFinish)) {
      bestErr = errs;
      bestFinish = tl.finish;
      bestItems = items;
    }
  }
  return bestItems ?? plan.items;
}

export const startPointName = (id: string | null) => (id ? (nodeById(id)?.name.th ?? id) : "");

/** ตรวจว่ากิจกรรมยังเริ่มได้หลัง earliest หรือไม่ (ใช้ใน UI) */
export const canStartAfter = (a: Activity, earliest: number) => nextStart(a, earliest) !== null;

/* ───────── หลายแผนให้เลือก ───────── */

export type PlanOptionId = "recommended" | "budget" | "relaxed" | "packed" | "alternative";
export interface PlanOption {
  id: PlanOptionId;
  label: string;
  blurb: string;
  items: PlanItem[];
  timeline: Timeline;
}

const setKey = (items: PlanItem[]) => items.map((i) => i.activityId).sort().join("|");

/**
 * จัดแผนหลายแบบจากเงื่อนไขเดียวกัน — ทุกแผนผ่านเงื่อนไขบังคับเหมือนกัน
 * แนะนำ = คะแนนรวมสูงสุด · ประหยัด = ยอดที่ทราบต่ำสุด · สบาย ๆ = เดินทาง+รอน้อยสุด · จัดเต็ม = เพิ่มอีก 1 กิจกรรม
 * แผนที่ซ้ำชุดกิจกรรมกันจะไม่แสดงซ้ำ
 */
export function generatePlanOptions(
  input: TripInput,
  opts: { mustInclude?: PlanItem[]; exclude?: string[]; weights?: Weights } = {},
): { base: GenerateResult; options: PlanOption[] } {
  const pool: Feasible[] = [];
  const base = generatePlan(input, { ...opts, collect: pool });
  if (!base.plan || !base.timeline) return { base, options: [] };
  const seen = new Set<string>();
  const options: PlanOption[] = [];
  const add = (id: PlanOptionId, label: string, blurb: string, items: PlanItem[], timeline: Timeline) => {
    const k = setKey(items);
    if (seen.has(k)) return false;
    seen.add(k);
    options.push({ id, label, blurb, items, timeline });
    return true;
  };
  add("recommended", "แนะนำ", "คะแนนรวมสูงสุดจากความสนใจ งบ เวลา และระยะทาง", base.plan.items, base.timeline);

  const cheap = [...pool].sort(
    (a, b) =>
      a.timeline.budget.unknownCount - b.timeline.budget.unknownCount ||
      a.timeline.budget.knownMax - b.timeline.budget.knownMax ||
      a.timeline.travelMin - b.timeline.travelMin ||
      a.key.localeCompare(b.key),
  );
  // ประหยัด: แสดงเฉพาะเมื่อถูกกว่าแผนแนะนำจริง และทราบราคาครบไม่น้อยกว่า
  const rec = base.timeline;
  for (const c of cheap) {
    const b = c.timeline.budget;
    if (b.unknownCount > rec.budget.unknownCount || b.knownMax >= rec.budget.knownMax) break;
    if (add("budget", "ประหยัด", `ถูกกว่าแผนแนะนำ ${Math.round(rec.budget.knownMax - b.knownMax).toLocaleString("en-US")} บาท`, c.items, c.timeline)) break;
  }

  const busy = (t: Timeline) => t.travelMin + t.bufferMin + t.entries.reduce((x, e) => x + e.wait, 0);
  const easy = [...pool].sort((a, b) => busy(a.timeline) - busy(b.timeline) || a.timeline.finish - b.timeline.finish || b.value - a.value || a.key.localeCompare(b.key));
  // สบาย ๆ: แสดงเฉพาะเมื่อเดินทาง+รอ น้อยกว่าแผนแนะนำจริง
  for (const c of easy) {
    if (busy(c.timeline) >= busy(rec)) break;
    if (add("relaxed", "สบาย ๆ", `เดินทางและรอน้อยกว่าแผนแนะนำ ${busy(rec) - busy(c.timeline)} นาที`, c.items, c.timeline)) break;
  }

  // อีกแบบ: คะแนนรวมสูงรองลงมา ที่ใช้ชุดกิจกรรมต่างออกไป
  const byValue = [...pool].sort((a, b) => b.value - a.value || a.key.localeCompare(b.key));
  for (const c of byValue) if (add("alternative", "อีกแบบ", "คะแนนรวมรองลงมา ใช้กิจกรรมต่างจากแผนแนะนำ", c.items, c.timeline)) break;

  const L = base.plan.items.length;
  if (L === input.pace && L < 5) {
    const r = generatePlan({ ...input, pace: L + 1 }, opts);
    if (r.plan && r.timeline && r.plan.items.length > L)
      add("packed", "จัดเต็ม", `${L + 1} กิจกรรม ใช้เวลาในวันมากขึ้น`, r.plan.items, r.timeline);
  }
  return { base, options };
}
