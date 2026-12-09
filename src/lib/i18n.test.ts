import { describe, expect, it } from "vitest";
import { tr } from "./i18n";

describe("tr", () => {
  it("uses exact entries and keeps surrounding spaces", () => {
    expect(tr(" เริ่มวางแผน ")).toBe(" Start planning ");
  });
  it("fills patterns and translates the values inside them", () => {
    expect(tr("1 ชม. 30 นาที")).toBe("1 hr 30 min");
    expect(tr("ตรงความสนใจ: งานคราฟต์")).toBe("Matches your interests: Crafts");
  });
  it("converts Thai dates to English", () => {
    expect(tr("เสาร์ 13 ธ.ค. 2569")).toBe("Saturday 13 Dec 2026");
  });
  it("leaves text without Thai alone", () => {
    expect(tr("฿650")).toBe("฿650");
  });
});
