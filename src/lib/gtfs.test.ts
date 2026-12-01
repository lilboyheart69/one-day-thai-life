import path from "node:path";
import { describe, expect, it } from "vitest";
import { buildTransitIndex, parseCsvLine } from "../../scripts/gtfs-core.mjs";
import anchors from "@/data/transit-anchors.json";
import { feedExpired, lineText, lookupLines, type TransitData } from "./transitLines";

const dir = path.join(__dirname, "__fixtures__/gtfs");

describe("GTFS import", () => {
  it("parses quoted csv", () => {
    expect(parseCsvLine('a,"b ""c""",d')).toEqual(["a", 'b "c"', "d"]);
  });
  it("finds one-seat rides in travel direction only", async () => {
    const idx = (await buildTransitIndex(dir, anchors)) as TransitData;
    expect(idx.feed?.version).toBe("20261110");
    const siamToJim = idx.legs["siam-bts>n-jim"];
    expect(siamToJim?.some((o) => o.line === "47" && o.board === "ป้ายหน้าสยาม" && o.stops === 3)).toBe(true);
    // ทริป t2 วิ่งจาก S2 ไป S1 ก็ต้องได้ทิศกลับด้วย
    expect(idx.legs["n-jim>siam-bts"]?.some((o) => o.line === "47" && o.headsign === "คลองเตย")).toBe(true);
    // รถไฟฟ้าใช้ชื่อยาวเมื่อไม่มีชื่อสั้น และจัดเป็น rail
    const rail = idx.legs["siam-bts>stadium-bts"]?.find((o) => o.mode === "rail");
    expect(rail?.line).toBe("สายสีลม");
    expect(rail?.agency).toBe("BTS");
    // ป้ายไกลเกินรัศมีไม่ถูกนับ
    expect(JSON.stringify(idx.legs)).not.toContain("ป้ายไกล");
  });
  it("lookup distinguishes demo places, no direct line and no data", async () => {
    const idx = { ...(await buildTransitIndex(dir, anchors)), source: null, generatedAt: null } as TransitData;
    expect(lookupLines("siam-bts", "n-jim", idx).kind).toBe("lines");
    expect(lookupLines("siam-bts", "n-leather", idx).kind).toBe("no_coords");
    expect(lookupLines("sanamchai-mrt", "n-jim", idx).kind).toBe("no_direct");
    expect(lookupLines("siam-bts", "n-jim", { feed: null, source: null, generatedAt: null, anchors: [], legs: {} }).kind).toBe("no_data");
    expect(feedExpired("2027-01-02", idx)).toBe(true);
    expect(feedExpired("2026-11-20", idx)).toBe(false);
    const l = lookupLines("siam-bts", "n-jim", idx);
    if (l.kind === "lines") expect(lineText(l.options[0])).toContain("รถเมล์สาย 47");
  });
});
