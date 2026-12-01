// แปลง data/tat-raw.json → src/data/tat.generated.json (ไม่ต้องใช้ key / อินเทอร์เน็ต)
//   node scripts/tat-import.mjs [ไฟล์ raw]
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { extractPlaces, transformTat } from "./tat-core.mjs";

const root = path.resolve(import.meta.dirname, "..");
const file = process.argv[2] ?? path.join(root, "data/tat-raw.json");
const raw = JSON.parse(readFileSync(file, "utf8"));
const places = raw.places ?? extractPlaces(raw);

// สถานีที่รู้ทั้งพิกัดจริงและตำแหน่งบนแผนผัง — ใช้เทียบพิกัด
const anchors = JSON.parse(readFileSync(path.join(root, "src/data/transit-anchors.json"), "utf8"));
const placesSrc = readFileSync(path.join(root, "src/data/places.ts"), "utf8");
const stations = anchors
  .filter((a) => a.id.endsWith("-bts") || a.id.endsWith("-mrt"))
  .map((a) => {
    const m = placesSrc.match(new RegExp(`id: "${a.id}".*?x: ([\\d.]+), y: ([\\d.]+)`));
    return m ? { ...a, x: Number(m[1]), y: Number(m[2]) } : null;
  })
  .filter(Boolean);
if (stations.length < 3) throw new Error("หาตำแหน่งสถานีบนแผนผังไม่ครบ (ต้องมีอย่างน้อย 3) — ตรวจ src/data/places.ts");

const actSrc = readFileSync(path.join(root, "src/data/activities.ts"), "utf8");
const existingNames = [...actSrc.matchAll(/name: \{ th: "([^"]+)"/g)].map((m) => m[1]);

const today = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
const res = transformTat(places, { stations, existingNames, today });
writeFileSync(
  path.join(root, "src/data/tat.generated.json"),
  JSON.stringify({ importedAt: today, fetchedAt: raw.fetchedAt ?? null, activities: res.activities, nodes: res.nodes }, null, 1),
);
const by = res.activities.reduce((m, a) => ((m[a.cluster] = (m[a.cluster] ?? 0) + 1), m), {});
console.log(`นำเข้า ${res.activities.length} จาก ${places.length} รายการ`, by);
const reasons = res.skipped.reduce((m, s) => ((m[s.reason.replace(/\d+/g, "N")] = (m[s.reason.replace(/\d+/g, "N")] ?? 0) + 1), m), {});
console.log("ข้ามเพราะ:", reasons);
