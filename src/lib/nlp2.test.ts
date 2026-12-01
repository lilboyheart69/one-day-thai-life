import { describe, expect, it } from "vitest";
import { parseNeeds } from "./nlp";

const chips = (t: string) => parseNeeds(t).suggestions.map((s) => s.chip);

describe("parseNeeds — feedback round 1", () => {
  it("reads group size and per-person budget split by spaces", () => {
    const r = parseNeeds("พวกเรา 4 คน อยากไปเกล้าผมมาลัยที่ปากคลองตลาด ถ่ายรูปกับดอกบัว ตกเย็นอยากปั่นจักรยานชมวัด งบไม่เกิน 600 ต่อคน");
    const people = r.suggestions.find((s) => s.chip === "people");
    const budget = r.suggestions.find((s) => s.chip === "budget");
    expect(people?.value).toBe(4);
    expect(budget?.value).toBe(600);
    expect(budget?.perPerson).toBe(true);
    expect(r.suggestions.map((s) => s.chip)).toEqual(expect.arrayContaining(["act:malai-hair-pkt", "act:lotus-pkt", "act:night-ride-rattanakosin", "photo"]));
    // “ตลาด” ในชื่อปากคลองตลาด ไม่ใช่หมวดวิถีชุมชน
    expect(r.suggestions.map((s) => s.chip)).not.toContain("interest:community");
    expect(r.unparsed).toEqual([]);
  });
  it("handles date-night text and English night ride", () => {
    const r = parseNeeds("เดทตอนเย็นกับแฟน อยากกินข้าวเย็นแล้วไปปั่นจักรยานกลางคืน night ride");
    expect(r.suggestions.find((s) => s.chip === "people")?.value).toBe(2);
    expect(chips("เดทตอนเย็นกับแฟน อยากกินข้าวเย็น night ride")).toEqual(expect.arrayContaining(["interest:food", "act:night-ride-rattanakosin"]));
    expect(r.unparsed).toEqual([]);
  });
  it("total budget, Thai digits and word numbers", () => {
    const a = parseNeeds("งบ ๒,๕๐๐ บาท ไปกัน สามคน");
    expect(a.suggestions.find((s) => s.chip === "budget")).toMatchObject({ value: 2500, perPerson: false });
    expect(a.suggestions.find((s) => s.chip === "people")?.value).toBe(3);
    expect(parseNeeds("คนละ 500").suggestions.find((s) => s.chip === "budget")).toMatchObject({ value: 500, perPerson: true });
  });
  it("elderly implies low walking; negation excludes trend", () => {
    expect(chips("พาคุณยายเที่ยว")).toContain("lowWalk");
    const r = parseNeeds("ไม่เอาจักรยาน");
    expect(r.excluded.map((s) => s.chip)).toContain("act:night-ride-rattanakosin");
  });
});

import { activityById } from "@/data/activities";
import { isWalkIn } from "./booking";
import { budgetHeadline } from "./timeline";
import type { BudgetSummary, TripInput } from "./types";

describe("walk-in and budget wording", () => {
  it("market and night ride are walk-in; workshops are not", () => {
    expect(isWalkIn(activityById("malai-hair-pkt")!)).toBe(true);
    expect(isWalkIn(activityById("night-ride-rattanakosin")!)).toBe(true);
    expect(isWalkIn(activityById("leather-keychain")!)).toBe(false);
  });
  it("always tells how much to prepare per person", () => {
    const b = { knownMin: 1368, knownMax: 2288, perPersonMin: 342, perPersonMax: 572, unknownCount: 1, unknownLabels: ["เลือกดอกบัวเป็นพร็อพถ่ายรูป ปากคลองตลาด"], status: "undetermined", remainingMin: null, lines: [] } as BudgetSummary;
    const t = budgetHeadline(b, { budget: 2400, people: 4 } as TripInput);
    expect(t).toContain("เตรียมประมาณ ฿342–572/คน");
    expect(t).toContain("ต้องถามราคา");
    expect(t).not.toContain("ยังตัดสินงบไม่ได้");
  });
});
