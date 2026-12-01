import { describe, expect, it } from "vitest";
import { blankInput } from "./demo";
import { earliestStartToday, todayBangkok } from "./format";

// เวลาไทย = UTC+7
const at = (hh: number, mm = 0) => new Date(Date.UTC(2026, 10, 25, hh - 7, mm));

describe("ค่าเริ่มต้นไม่ตั้งเวลาที่ผ่านไปแล้ว", () => {
  it("เช้า: เริ่ม 10:00 ตามปกติ", () => {
    const now = at(8);
    const i = blankInput(todayBangkok(now), now);
    expect(i.start).toBe(600);
    expect(i.end).toBe(1020);
  });
  it("บ่าย 15:58: ตั้งเป็นพรุ่งนี้ 10:00 (วันนี้เริ่มได้ 16:30)", () => {
    const now = at(15, 58);
    expect(earliestStartToday(now)).toBe(990);
    const i = blankInput(todayBangkok(now), now);
    expect(i.date).toBe("2026-11-26");
    expect([i.start, i.end]).toEqual([600, 1020]);
  });
  it("ดึก 21:00: ขยับเป็นพรุ่งนี้ 10:00", () => {
    const now = at(21);
    const i = blankInput(todayBangkok(now), now);
    expect(i.date).toBe("2026-11-26");
    expect(i.start).toBe(600);
  });
  it("วันอื่นไม่ถูกแตะ", () => {
    const now = at(18);
    expect(blankInput("2026-11-28", now).start).toBe(600);
  });
});
