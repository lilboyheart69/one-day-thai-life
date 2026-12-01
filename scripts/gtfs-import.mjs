// ใช้: node scripts/gtfs-import.mjs <ไฟล์ GTFS .zip หรือโฟลเดอร์>
// สร้าง src/data/transit.generated.json — สายที่นั่งต่อเดียวถึงระหว่างจุดที่มีพิกัดจริง
import { execFileSync } from "node:child_process";
import { mkdtempSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { buildTransitIndex, readAnchors } from "./gtfs-core.mjs";

const input = process.argv[2];
if (!input) {
  console.error("ใช้: node scripts/gtfs-import.mjs <gtfs.zip|โฟลเดอร์>");
  process.exit(1);
}
let dir = input;
if (statSync(input).isFile()) {
  dir = mkdtempSync(path.join(tmpdir(), "gtfs-"));
  execFileSync("unzip", ["-q", "-o", input, "-d", dir]);
}
const root = path.resolve(import.meta.dirname, "..");
const anchors = readAnchors(path.join(root, "src/data/transit-anchors.json"));
const t0 = Date.now();
const idx = await buildTransitIndex(dir, anchors);
const out = {
  ...idx,
  source: {
    name: "Namtang GTFS — สำนักงานนโยบายและแผนการขนส่งและจราจร (สนข.)",
    license: "CC BY 4.0",
    attribution: "Office of Transport and Traffic Policy and Planning, Thailand",
  },
  generatedAt: new Date().toISOString().slice(0, 10),
};
writeFileSync(path.join(root, "src/data/transit.generated.json"), JSON.stringify(out, null, 1));
const n = Object.values(idx.legs).reduce((s, l) => s + l.length, 0);
console.log(`เสร็จใน ${((Date.now() - t0) / 1000).toFixed(1)} วินาที · ${Object.keys(idx.legs).length} คู่จุด · ${n} ตัวเลือกสาย · ฟีด ${idx.feed?.version ?? "?"} (${idx.feed?.start ?? "?"}–${idx.feed?.end ?? "?"})`);
