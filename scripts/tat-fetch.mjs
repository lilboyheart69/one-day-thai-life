// รันในเครื่องของคุณ (ต้องมี API key จาก tatdataapi.io):
//   TAT_API_KEY=xxxx node scripts/tat-fetch.mjs --probe     ← ทดลองยิง 1 ครั้ง ดูหน้าตาข้อมูล
//   TAT_API_KEY=xxxx node scripts/tat-fetch.mjs             ← ดึงข้อมูลกรุงเทพฯ ตามคำค้น บันทึกที่ data/tat-raw.json
// key อ่านจากตัวแปรแวดล้อมเท่านั้น ไม่ถูกเขียนลงไฟล์ใด ๆ
//
// ปรับได้ถ้าเอกสาร API ระบุต่างจากนี้:
//   TAT_BASE (ค่าเริ่ม https://tatdataapi.io/api/v2)   TAT_PATH (ค่าเริ่ม /places)
//   TAT_KEY_HEADER (ค่าเริ่ม x-api-key)                TAT_PAGE_SIZE (ค่าเริ่ม 50)
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { extractPlaces } from "./tat-core.mjs";

const key = process.env.TAT_API_KEY;
if (!key) {
  console.error("ยังไม่ได้ตั้ง TAT_API_KEY — สมัครที่ https://tatdataapi.io/register แล้วรันใหม่");
  process.exit(1);
}
const BASE = process.env.TAT_BASE ?? "https://tatdataapi.io/api/v2";
const PATH = process.env.TAT_PATH ?? "/places";
const KEY_HEADER = process.env.TAT_KEY_HEADER ?? "x-api-key";
const SIZE = Number(process.env.TAT_PAGE_SIZE ?? 50);
const probe = process.argv.includes("--probe");

/** คำค้นตามย่านและประเภทที่แอปรองรับ */
const KEYWORDS = ["พระนคร", "ปทุมวัน", "ราชเทวี", "สัมพันธวงศ์", "บางรัก", "คลองสาน", "ป้อมปราบศัตรูพ่าย", "วัด", "พิพิธภัณฑ์", "ตลาด", "หอศิลป์", "ชุมชน"];

async function get(params) {
  const url = new URL(BASE + PATH);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, String(v));
  const res = await fetch(url, { headers: { [KEY_HEADER]: key, "Accept-Language": "th", Accept: "application/json" } });
  const text = await res.text();
  if (!res.ok) throw new Error(`${res.status} ${res.statusText} — ${url.pathname}${url.search}\n${text.slice(0, 300)}`);
  return JSON.parse(text);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

if (probe) {
  const json = await get({ keyword: "วัด", provinceName: "กรุงเทพมหานคร", numberOfResult: 2, pagenumber: 1 });
  console.log(JSON.stringify(json, null, 2).slice(0, 3000));
  console.log(`\nพบ ${extractPlaces(json).length} รายการในคำตอบ — ถ้าเป็น 0 ให้ส่งข้อความด้านบนมาให้ปรับตัวแปลง`);
  process.exit(0);
}

const all = new Map();
for (const keyword of KEYWORDS) {
  for (let page = 1; page <= 5; page++) {
    const json = await get({ keyword, provinceName: "กรุงเทพมหานคร", numberOfResult: SIZE, pagenumber: page });
    const list = extractPlaces(json);
    list.forEach((p) => all.set(String(p.placeId ?? p.id), p));
    process.stdout.write(`\r${keyword} หน้า ${page}: +${list.length} (รวม ${all.size})        `);
    if (list.length < SIZE) break;
    await sleep(400); // ไม่ยิงถี่เกิน
  }
}
const out = path.resolve(import.meta.dirname, "../data/tat-raw.json");
mkdirSync(path.dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify({ fetchedAt: new Date().toISOString(), source: BASE + PATH, places: [...all.values()] }, null, 1));
console.log(`\nบันทึก ${all.size} รายการที่ ${out}`);
