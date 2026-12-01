import path from "node:path";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { extractPlaces, fitAffine, transformTat } from "../../scripts/tat-core.mjs";
import type { MapNode } from "@/data/places";
import type { Activity } from "./types";

const fixture = JSON.parse(readFileSync(path.join(__dirname, "__fixtures__/tat-sample.json"), "utf8"));
const stations = [
  { id: "siam-bts", name: "BTS สยาม", lat: 13.7457, lng: 100.5341, x: 62, y: 38 },
  { id: "stadium-bts", name: "BTS สนามกีฬาแห่งชาติ", lat: 13.7465, lng: 100.529, x: 53, y: 38 },
  { id: "sanamchai-mrt", name: "MRT สนามไชย", lat: 13.7441, lng: 100.4943, x: 14, y: 40 },
  { id: "wadmangkon-mrt", name: "MRT วัดมังกร", lat: 13.7424, lng: 100.5102, x: 34, y: 66 },
];
type Out = { activities: Activity[]; nodes: MapNode[]; skipped: { reason: string }[] };
const run = () => transformTat(fixture.places, { stations, existingNames: ["พิพิธภัณฑ์บ้านจิม ทอมป์สัน"], today: "2026-11-25" }) as unknown as Out;

describe("TAT import", () => {
  it("keeps only approved Bangkok attractions inside supported districts", () => {
    const r = run();
    expect(r.activities.map((a) => a.id).sort()).toEqual(["tat-PTEST001", "tat-PTEST002", "tat-PTEST003", "tat-PTEST004"]);
    const reasons = r.skipped.map((s) => s.reason).join(" | ");
    for (const w of ["ประเภทที่ไม่ใช่", "ไม่ใช่กรุงเทพฯ", "นอกย่าน", "สถานะ pending", "มีในแอปแล้ว", "ซ้ำ"]) expect(reasons).toContain(w);
  });
  it("maps fields honestly: real coords, estimated hours/duration, unknown price", () => {
    const a = run().activities.find((x) => x.id === "tat-PTEST001")!;
    expect(a).toMatchObject({ cluster: "oldtown", district: "พระนคร", coords: { lat: 13.747, lng: 100.493 }, price: { kind: "ask" }, hoursEstimated: true, durationEstimated: true, reliability: "public", indoor: "indoor", categories: ["history"] });
    expect(a.access?.station).toBe("MRT สนามไชย");
    expect(a.address.th).toContain("เขตพระนคร");
    expect(a.source.label).toContain("TAT");
    expect(run().activities.find((x) => x.id === "tat-PTEST004")!.categories).toEqual(["community"]);
  });
  it("places nodes near the right stations on the schematic", () => {
    const toXY = fitAffine(stations);
    const s = toXY(13.7457, 100.5341);
    expect(Math.abs(s.x - 62)).toBeLessThan(12);
    const r = run();
    const n = r.nodes.find((x) => x.id === "n-tat-PTEST001")!;
    expect(n.cluster).toBe("oldtown");
    expect(n.x).toBeLessThan(40);
  });
  it("reads wrapped API responses", () => {
    expect(extractPlaces({ data: [{ placeId: 1 }] })).toHaveLength(1);
    expect(extractPlaces({ result: { data: [{}, {}] } })).toHaveLength(2);
    expect(extractPlaces([{}])).toHaveLength(1);
  });
});
