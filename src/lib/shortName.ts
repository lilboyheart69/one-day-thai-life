import type { Activity } from "./types";
import { tx } from "./format";

/** ชื่อสั้นสำหรับชิปในการ์ดเลือกแผน (ชื่อเต็มยังใช้ในไทม์ไลน์และหน้ารายละเอียด) */
const SHORT: Record<string, string> = {
  "leather-keychain": "พวงกุญแจหนัง",
  "indoor-lunch": "ศูนย์อาหาร",
  "wooden-house-cafe": "คาเฟ่บ้านไม้",
  "gallery-cafe": "คาเฟ่แกลเลอรี",
  "batik-painting": "บาติก",
  "ceramic-beginner": "ปั้นเซรามิก",
  "jim-thompson-house": "บ้านจิมฯ",
  "gigipayne-studio": "GIGIPAYNE",
  "grandpalace-lunch": "อาหารไทย",
  "supanniga-tha-tien": "สุพรรณิการ์",
  "riverside-coffee": "กาแฟริมน้ำ",
  "malai-hair-pkt": "มาลัย",
  "lotus-pkt": "ดอกบัว",
  "night-ride-rattanakosin": "ปั่นกลางคืน",
  "thai-cooking-2": "ทำอาหารไทย",
  "oldtown-market-walk": "ตลาดเก่า",
  "thai-pattern-print": "ภาพพิมพ์ลายไทย",
  "oldtown-exhibition": "นิทรรศการเมืองเก่า",
  "shophouse-lunch": "ร้านห้องแถว",
  "canal-cafe": "คาเฟ่ริมคลอง",
  "riverside-silver": "เครื่องเงิน",
  "warehouse-cafe": "คาเฟ่โกดัง",
  "talat-noi-tasting": "ตลาดน้อย",
  "street-art-walk": "สตรีทอาร์ต",
};

const PREFIXES = ["เวิร์กช็อป", "พิพิธภัณฑ์", "นิทรรศการ", "พักดื่ม", "อาหารกลางวัน"];

export function shortName(a: Activity): string {
  if (SHORT[a.id]) return SHORT[a.id];
  let n = tx(a.name).split(/\s+/)[0];
  for (const p of PREFIXES) if (n.startsWith(p) && n.length > p.length + 2) n = n.slice(p.length);
  return n.length > 14 ? `${n.slice(0, 13)}…` : n;
}
