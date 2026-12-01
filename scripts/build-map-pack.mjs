// แพ็กแผนที่ใจกลางกรุงเทพฯ (สไตล์ + ไทล์ + ฟอนต์ + ไอคอน จาก OpenFreeMap / OSM) เป็นไฟล์เดียว
// ใช้กับเดโมไฟล์เดียวและหน้า Claude artifact ที่โหลดจากเว็บอื่นไม่ได้ — รันใหม่เมื่ออยากอัปเดตแผนที่
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { gzipSync } from "node:zlib";

const root = path.resolve(import.meta.dirname, "..");
const OUT = path.join(root, "dist-demo/map-pack.json");
// ครอบทุกจุดที่มีพิกัดจริงใน src/data/places.ts พร้อมขอบเผื่อ
const BBOX = [100.46, 13.7, 100.58, 13.78]; // [ตะวันตก, ใต้, ตะวันออก, เหนือ]
const MIN_Z = 10, MAX_Z = 14; // ไทล์ OpenMapTiles มีถึง z14 แล้ว MapLibre ขยายต่อเอง
const RANGES = ["0-255", "256-511", "3584-3839", "8192-8447"]; // ละติน, ไทย, เครื่องหมาย

const get = async (url, as = "buffer") => {
  for (let t = 0; t < 4; t++) {
    const r = await fetch(url);
    if (r.ok) return as === "json" ? r.json() : Buffer.from(await r.arrayBuffer());
    if (r.status === 404) return null;
    await new Promise((ok) => setTimeout(ok, 1500 * (t + 1)));
  }
  throw new Error("fetch failed: " + url);
};
const tile = (lng, lat, z) => {
  const n = 2 ** z, r = (lat * Math.PI) / 180;
  return [Math.floor(((lng + 180) / 360) * n), Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n)];
};

const style = await get("https://tiles.openfreemap.org/styles/liberty", "json");
const files = {};
// บีบอัด gzip (ยกเว้น png ที่บีบมาแล้ว) ให้ไฟล์ไม่เกิน 16 MB — ฝั่งเบราว์เซอร์คลายด้วย DecompressionStream
const put = (key, buf) => buf && (files[key] = (key.endsWith(".png") ? buf : gzipSync(buf, { level: 9 })).toString("base64"));

// ไทล์เวกเตอร์
const tj = await get(style.sources.openmaptiles.url, "json");
for (let z = MIN_Z; z <= MAX_Z; z++) {
  const [x0, y0] = tile(BBOX[0], BBOX[3], z), [x1, y1] = tile(BBOX[2], BBOX[1], z);
  for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) put(`t/${z}/${x}/${y}`, await get(tj.tiles[0].replace("{z}", z).replace("{x}", x).replace("{y}", y)));
}
// ฟอนต์ของป้ายชื่อ
const fonts = new Set(style.layers.flatMap((l) => (l.layout?.["text-font"] ? [l.layout["text-font"].join(",")] : [])));
for (const f of fonts) for (const r of RANGES) put(`g/${f}/${r}`, await get(style.glyphs.replace("{fontstack}", encodeURIComponent(f)).replace("{range}", r)));
// ไอคอน (ทั้งจอปกติและจอความละเอียดสูง)
for (const sfx of ["", "@2x"]) for (const ext of ["json", "png"]) put(`s/ofm${sfx}.${ext}`, await get(`${style.sprite}${sfx}.${ext}`));

// ชี้ทุกอย่างไปที่แพ็ก และตัดแผนที่ภาพนูนต่ำระดับโลก (ไม่จำเป็นในเมือง)
delete style.sources.ne2_shaded;
style.layers = style.layers.filter((l) => l.source !== "ne2_shaded");
style.sources.openmaptiles = { type: "vector", tiles: ["pack://t/{z}/{x}/{y}"], minzoom: 0, maxzoom: MAX_Z, attribution: tj.attribution };
style.glyphs = "pack://g/{fontstack}/{range}";
style.sprite = "pack://s/ofm";

mkdirSync(path.dirname(OUT), { recursive: true });
const json = JSON.stringify({ style, bbox: BBOX, minzoom: MIN_Z, files });
writeFileSync(OUT, json);
console.log("map-pack.json", Object.keys(files).length, "files", (json.length / 1024 / 1024).toFixed(1) + " MB");
