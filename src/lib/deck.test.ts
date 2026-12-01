import { describe, expect, it } from "vitest";
import { generatePlanOptions } from "./engine";
import { deckDemoInput, DECK_MUSTS } from "./demo";
import { computeTimeline } from "./timeline";

const musts = DECK_MUSTS.map((id) => ({ activityId: id, booking: "none" as const }));

describe("แผนเดโมพิตช์ (สถานที่จริง)", () => {
  it("เริ่ม 10:00 จัดไม่ได้ เพราะต้องรอรอบ 13:00 ของ GIGIPAYNE", () => {
    const r = generatePlanOptions({ ...deckDemoInput("2026-11-28"), start: 10 * 60 }, { mustInclude: musts });
    expect(r.base.plan).toBeNull();
  });
  it("เริ่ม 08:30 ได้ครบ 4 กิจกรรม GIGIPAYNE รอบ 09:00", () => {
    const input = { ...deckDemoInput("2026-11-28") };
    const r = generatePlanOptions(input, { mustInclude: musts });
    expect(r.base.plan).not.toBeNull();
    const tl = computeTimeline({ ...r.base.plan!, input } as never);
    expect(tl.entries.map((e) => e.activity.id).sort()).toEqual([...DECK_MUSTS].sort());
    const gigi = tl.entries.find((e) => e.activity.id === "gigipayne-studio")!;
    expect(gigi.start).toBe(9 * 60);
    expect(tl.entries.length).toBe(4);
    expect(tl.warnings.filter((w) => w.level === "error")).toEqual([]);
  });
});
