import { describe, expect, it } from "vitest";
import { blankInput, mayDemoInput } from "./demo";
import { activityWindow, DEFAULT_WEIGHTS, findAlternatives, generatePlan, generatePlanOptions } from "./engine";
import { hhmm } from "./format";
import { parseNeeds } from "./nlp";
import { assessChange, changeMessage } from "./changes";
import { activityById } from "@/data/activities";
import { computeTimeline } from "./timeline";
import type { TripInput } from "./types";

const DATE = "2026-11-21"; // เสาร์

describe("weights", () => {
  it("default weights sum to 100", () => {
    expect(Object.values(DEFAULT_WEIGHTS).reduce((a, b) => a + b, 0)).toBe(100);
  });
});

describe("May demo case", () => {
  const input = mayDemoInput(DATE);
  const res = generatePlan(input);

  it("picks workshop → indoor lunch → photo café", () => {
    expect(res.plan?.items.map((i) => i.activityId)).toEqual(["leather-keychain", "indoor-lunch", "wooden-house-cafe"]);
  });

  it("matches the demo table exactly", () => {
    const tl = res.timeline!;
    const rows = tl.entries.map((e) => [hhmm(e.legStart), hhmm(e.start), hhmm(e.end)]);
    expect(rows).toEqual([
      ["10:00", "10:20", "11:50"],
      ["11:50", "12:05", "13:05"],
      ["13:05", "13:25", "14:25"],
    ]);
    expect(hhmm(tl.returnStart!)).toBe("14:25");
    expect(hhmm(tl.finish)).toBe("14:45");
    expect(tl.budget.knownMin).toBe(1165);
    expect(tl.budget.knownMax).toBe(1165);
    expect(tl.budget.status).toBe("within");
    expect(tl.budget.remainingMin).toBe(335);
    expect(tl.travelMin).toBe(49);
    expect(tl.bufferMin).toBe(26);
  });

  it("reasons reference real activity data", () => {
    const r = res.plan!.items[0].reasons!.join(" | ");
    expect(r).toContain("งานคราฟต์");
    expect(r).toContain("10:20");
    expect(r).toContain("฿650/คน");
  });

  it("changing chips changes the plan (food interest, no café)", () => {
    const r2 = generatePlan({ ...input, interests: ["food"], requireCafe: false, photo: false });
    expect(r2.plan?.items.map((i) => i.activityId)).not.toEqual(res.plan?.items.map((i) => i.activityId));
  });

  it("swapping café recalculates totals", () => {
    const alts = findAlternatives({ input, items: res.plan!.items }, 2);
    const gallery = alts.find((a) => a.activity.id === "gallery-cafe");
    expect(gallery).toBeDefined();
    expect(gallery!.timeline.budget.knownMin).not.toBe(1165);
    expect(gallery!.deltaFinish).toBeLessThan(0);
  });

  it("organizer cancellation offers another workshop, keeps lunch & café", () => {
    const items = res.plan!.items.map((it, i) => (i === 0 ? { ...it, cancelledByOrganizer: true } : it));
    const alts = findAlternatives({ input, items }, 0);
    expect(alts[0].ok).toBe(true);
    expect(alts[0].activity.categories).toContain("craft");
    expect(alts[0].items.slice(1).map((i) => i.activityId)).toEqual(["indoor-lunch", "wooden-house-cafe"]);
  });
});

describe("multiple plan options", () => {
  const input = mayDemoInput(DATE);
  const { options } = generatePlanOptions(input);
  it("keeps the recommended plan identical to the demo table", () => {
    expect(options[0].id).toBe("recommended");
    expect(options[0].items.map((i) => i.activityId)).toEqual(["leather-keychain", "indoor-lunch", "wooden-house-cafe"]);
    expect(options[0].timeline.budget.knownMin).toBe(1165);
  });
  it("offers at least 2 distinct plans, all passing hard constraints", () => {
    expect(options.length).toBeGreaterThanOrEqual(2);
    const keys = new Set(options.map((o) => o.items.map((i) => i.activityId).sort().join("|")));
    expect(keys.size).toBe(options.length);
    for (const o of options) {
      expect(o.timeline.warnings.filter((w) => w.level === "error")).toHaveLength(0);
      expect(o.timeline.entries.every((e) => e.activity.indoor === "indoor")).toBe(true);
      expect(o.timeline.entries.some((e) => e.activity.categories.includes("cafe"))).toBe(true);
    }
  });
  it("budget option is not more expensive than recommended", () => {
    const b = options.find((o) => o.id === "budget");
    if (b) expect(b.timeline.budget.knownMax).toBeLessThanOrEqual(options[0].timeline.budget.knownMax);
  });
});

describe("edge cases", () => {
  const base: TripInput = mayDemoInput(DATE);

  it("budget too small → no plan, with suggestions", () => {
    const r = generatePlan({ ...base, budget: 300 });
    expect(r.plan).toBeNull();
    expect(r.diagnosis.suggestions.some((s) => s.id === "budget" && s.relaxesHard)).toBe(true);
  });

  it("unknown price is never treated as zero", () => {
    const tl = computeTimeline({
      input: { ...base, indoorOnly: false },
      items: [{ activityId: "thai-pattern-print", booking: "none" }],
    });
    expect(tl.budget.unknownCount).toBe(1);
    expect(tl.budget.status).toBe("undetermined");
    expect(tl.warnings.some((w) => w.code === "price_unknown")).toBe(true);
  });

  it("missed slot when pinned too early", () => {
    const tl = computeTimeline({
      input: base,
      items: [{ activityId: "leather-keychain", booking: "none", pinnedStart: 10 * 60 }],
    });
    expect(tl.warnings.some((w) => w.code === "slot_missed")).toBe(true);
  });

  it("conflicting order (two workshops overlapping slots) is flagged", () => {
    const tl = computeTimeline({
      input: base,
      items: [
        { activityId: "leather-keychain", booking: "none" },
        { activityId: "batik-painting", booking: "none", pinnedStart: 10 * 60 + 45 },
      ],
    });
    expect(tl.warnings.some((w) => w.level === "error")).toBe(true);
  });

  it("changing people recalculates budget and checks group minimum", () => {
    const items = [{ activityId: "thai-cooking-2", booking: "none" as const }];
    const one = computeTimeline({ input: base, items });
    expect(one.warnings.some((w) => w.code === "group_too_small")).toBe(true);
    const two = computeTimeline({ input: { ...base, people: 2, budget: 3000 }, items });
    expect(two.warnings.some((w) => w.code === "group_too_small")).toBe(false);
    expect(two.budget.knownMin).toBeGreaterThan(one.budget.knownMin);
  });

  it("per-group price is not multiplied by people", () => {
    const tl = computeTimeline({
      input: { ...base, people: 3, budget: 5000, indoorOnly: false, endPoint: null, startPoint: "wadmangkon-mrt" },
      items: [{ activityId: "riverside-silver", booking: "none" }],
    });
    const line = tl.budget.lines.find((l) => l.label.includes("เครื่องเงิน") && !l.label.startsWith("เดินทาง"));
    expect(line?.min).toBe(1800);
  });

  it("no plan passes constraints → diagnosis lists blockers", () => {
    const r = generatePlan({ ...base, start: 16 * 60, end: 17 * 60 });
    expect(r.plan).toBeNull();
    expect(r.diagnosis.removed.length + r.diagnosis.blockers.length).toBeGreaterThan(0);
  });
});

describe("Thai rule parser", () => {
  it("parses May's text into chips", () => {
    const r = parseNeeds("ไม่ชอบอากาศร้อน อยากทำกิจกรรมในอาคาร และแวะคาเฟ่ถ่ายรูป");
    const chips = r.suggestions.map((s) => s.chip);
    expect(chips).toContain("indoorOnly");
    expect(chips).toContain("requireCafe");
    expect(chips).toContain("photo");
  });
  it("reports unparsed segments", () => {
    const r = parseNeeds("อยากเจอแมว ทำงานคราฟต์");
    expect(r.unparsed).toContain("อยากเจอแมว");
    expect(r.suggestions.map((s) => s.chip)).toContain("interest:craft");
  });
  it("handles negated interests", () => {
    const r = parseNeeds("ไม่ชอบพิพิธภัณฑ์");
    expect(r.excluded.map((s) => s.chip)).toContain("interest:history");
  });
});

describe("booking changes after booking", () => {
  const input = mayDemoInput(DATE);
  const r = generatePlan(input);
  const tl = r.timeline!;
  const ws = tl.entries[0]; // เวิร์กช็อปหนัง 10:20
  const early = new Date("2026-11-19T10:00:00+07:00"); // ก่อนเริ่ม > 24 ชม.
  const late = new Date("2026-11-21T08:00:00+07:00"); // ก่อนเริ่ม ~2 ชม.

  it("2 → 1 person before cutoff: full refund of the removed seat", () => {
    const im = assessChange({ input: { ...input, people: 2 } }, ws, "reduce_people", 1, early);
    expect(im.beforeCutoff).toBe(true);
    expect(im.affected).toEqual({ min: 650, max: 650 });
    expect(im.refundEstimate).toEqual({ min: 650, max: 650 });
  });
  it("2 → 1 person after cutoff: no refund per policy, substitute suggested", () => {
    const im = assessChange({ input: { ...input, people: 2 } }, ws, "reduce_people", 1, late);
    expect(im.beforeCutoff).toBe(false);
    expect(im.refundEstimate).toEqual({ min: 0, max: 0 });
    expect(im.notes.join(" ")).toContain("คนอื่นมาแทน");
  });
  it("below group minimum is flagged with the shop's rule", () => {
    const e = { activity: activityById("thai-cooking-2")!, start: 13 * 60 + 30 };
    const im = assessChange({ input: { ...input, people: 2 } }, e, "reduce_people", 1, early);
    expect(im.belowMinimum).toBe(true);
    expect(im.notes.join(" ")).toContain("รวมกับกลุ่มอื่น");
  });
  it("per-group price: nothing to refund when people drop", () => {
    const e = { activity: activityById("riverside-silver")!, start: 10 * 60 };
    const im = assessChange({ input: { ...input, people: 3, budget: 5000 } }, e, "reduce_people", 2, early);
    expect(im.perGroupPrice).toBe(true);
    expect(im.affected).toEqual({ min: 0, max: 0 });
  });
  it("unknown price → refund cannot be estimated (never zero)", () => {
    const e = { activity: activityById("thai-pattern-print")!, start: 11 * 60 };
    const im = assessChange({ input: { ...input, people: 2 } }, e, "cancel", 0, early);
    expect(im.refundEstimate).toBeNull();
    expect(im.policy).toBeNull();
  });
  it("message contains activity, date, slot and people change", () => {
    const m = changeMessage({ input: { ...input, people: 2 } }, ws, "reduce_people", 1);
    expect(m).toContain("เวิร์กช็อปพวงกุญแจหนังทำมือ");
    expect(m).toContain("10:20");
    expect(m).toContain("จาก 2 คน เหลือ 1 คน");
  });
});

import { buildRide, rideEndpoint, shouldSuggestRide, RIDE_PROVIDERS } from "./rides";
import { ACTIVITIES as ALL_ACTS } from "@/data/activities";

describe("ride handoff", () => {
  const leg = (mode: "walk" | "transit" | "taxi", minutes: number) => ({ from: "a", to: "b", mode, minutes, buffer: 5, cost: 0, costUnit: "person" as const, estimated: true });
  it("suggests rides only on longer legs", () => {
    expect(shouldSuggestRide(leg("walk", 7), false)).toBe(false);
    expect(shouldSuggestRide(leg("walk", 10), true)).toBe(true);
    expect(shouldSuggestRide(leg("transit", 8), false)).toBe(false);
    expect(shouldSuggestRide(leg("transit", 12), false)).toBe(true);
    expect(shouldSuggestRide(leg("taxi", 6), false)).toBe(true);
    expect(shouldSuggestRide(leg("walk", 0), true)).toBe(false);
  });
  it("demo endpoints are not usable; stations are", () => {
    expect(rideEndpoint("siam-bts").real).toBe(true);
    const demo = ALL_ACTS.find((a) => a.reliability === "demo")!;
    expect(rideEndpoint(demo.node).real).toBe(false);
    expect(rideEndpoint(demo.node).address).toBeNull();
    const r = buildRide("siam-bts", demo.node, 600, 2, false);
    expect(r.usable).toBe(false);
  });
  it("real activity gives call time, fare range and car count", () => {
    const real = ALL_ACTS.find((a) => a.reliability !== "demo");
    if (!real) return;
    const r = buildRide("siam-bts", real.node, 600, 5, false);
    expect(r.usable).toBe(true);
    expect(r.callAt).toBe(595);
    expect(r.cars).toBe(2);
    expect(r.fareMin).toBeGreaterThan(0);
    expect(r.fareMax).toBeGreaterThan(r.fareMin);
    expect(r.to.address).toBeTruthy();
  });
  it("providers use https official links", () => {
    expect(RIDE_PROVIDERS.every((p) => p.url.startsWith("https://"))).toBe(true);
  });
});

import { sinceText, trendFresh, trendingActivities, trendAgeMonths } from "./trends";

describe("trending", () => {
  it("lists fresh trends newest first, each with sources", () => {
    const list = trendingActivities("2026-11-20");
    expect(list.map((a) => a.id)).toEqual(["night-ride-rattanakosin", "malai-hair-pkt", "lotus-pkt"]);
    expect(list.every((a) => a.trend!.sources.length >= 2 && a.reliability !== "demo")).toBe(true);
  });
  it("hides stale trends after 60 days", () => {
    const a = trendingActivities("2026-11-20")[0];
    expect(trendFresh(a, "2027-01-18")).toBe(true);
    expect(trendFresh(a, "2027-01-20")).toBe(false);
    expect(trendingActivities("2027-03-01")).toHaveLength(0);
  });
  it("formats Thai month", () => {
    expect(sinceText("2026-09")).toBe("ก.ย. 2569");
    expect(trendAgeMonths("2026-09", "2026-11-20")).toBe(2);
  });
});

import { activityById as actById } from "@/data/activities";
import { routeLegs, routeMapUrl, routeSummary } from "./route";

describe("night ride route", () => {
  const r = actById("night-ride-rattanakosin")!.route!;
  it("has the 7 poster stops in order", () => {
    expect(r.stops.map((s) => s.name)).toEqual(["สะพานพุทธ", "ปากคลองตลาด", "ท่าเตียน", "วัดโพธิ์", "พระบรมมหาราชวัง", "เสาชิงช้า", "อนุสาวรีย์ประชาธิปไตย"]);
  });
  it("estimates a plausible distance and time", () => {
    const s = routeSummary(r);
    expect(s.km).toBeGreaterThan(3);
    expect(s.km).toBeLessThan(8);
    expect(routeLegs(r)).toHaveLength(6);
    expect(s.rideMin).toBeGreaterThan(15);
  });
  it("builds a maps url with 5 waypoints", () => {
    const u = routeMapUrl(r);
    expect(u).toContain("travelmode=bicycling");
    expect(decodeURIComponent(u.split("waypoints=")[1].split("&")[0]).split("|")).toHaveLength(5);
  });
});

describe("must-include activity outside the trip window", () => {
  const NIGHT = "night-ride-rattanakosin";
  const must = [{ activityId: NIGHT, booking: "none" as const }];
  const day = { ...blankInput(DATE), pace: 1 }; // 10:00–17:00 แต่ปั่นกลางคืนเปิด 19:30–22:30

  it("window follows the activity hours, clamped to 06:00–23:00", () => {
    const w = activityWindow(activityById(NIGHT)!)!;
    expect([hhmm(w.from), hhmm(w.to), hhmm(w.start), hhmm(w.end)]).toEqual(["19:30", "22:30", "18:30", "23:00"]);
  });

  it("no plan, but the first suggestion jumps straight to the activity hours", () => {
    const r = generatePlan(day, { mustInclude: must });
    expect(r.plan).toBeNull();
    expect(r.diagnosis.suggestions[0]).toMatchObject({ id: "must-window", patch: { start: 18 * 60 + 30, end: 23 * 60 } });
  });

  it("applying that suggestion yields a plan containing the activity", () => {
    const patch = generatePlan(day, { mustInclude: must }).diagnosis.suggestions[0].patch;
    const r = generatePlan({ ...day, ...patch }, { mustInclude: must });
    expect(r.plan?.items.map((i) => i.activityId)).toContain(NIGHT);
  });
});

describe("real places (checked on official sites)", () => {
  const must = (id: string) => [{ activityId: id, booking: "none" as const }];
  it.each(["wat-pho", "museum-siam", "bacc"])("%s can be planned on a Saturday", (id) => {
    const r = generatePlan({ ...blankInput(DATE), pace: 2 }, { mustInclude: must(id) });
    expect(r.plan?.items.map((i) => i.activityId)).toContain(id);
  });
  it("Museum Siam and BACC are closed on Mondays", () => {
    const monday = { ...blankInput("2026-11-23"), pace: 2 };
    for (const id of ["museum-siam", "bacc"]) expect(generatePlan(monday, { mustInclude: must(id) }).plan).toBeNull();
  });
});
