import type { CategoryId } from "./types";

/**
 * กฎจับข้อความภาษาไทยแบบง่าย (ไม่ใช่ AI) — เสนอชิปให้ผู้ใช้ยืนยันเอง
 * ส่วนที่จับไม่ได้จะแสดงให้ผู้ใช้เลือกเงื่อนไขเองผ่านชิป
 */
export type ChipId =
  | `interest:${CategoryId}`
  | "indoorOnly"
  | "requireCafe"
  | "photo"
  | "lowWalk"
  | "budgetSaver"
  | "people"
  | "budget"
  | `act:${string}`;

export interface Suggestion {
  chip: ChipId;
  label: string;
  because: string; // ส่วนข้อความที่ทำให้เสนอ
  /** ค่าที่อ่านได้ (จำนวนคน / งบ) */
  value?: number;
  perPerson?: boolean;
}

/** คำที่หมายถึงกิจกรรมเฉพาะ (เช่น เทรนด์) — เสนอเป็น “ต้องมีในแผน” */
const ACTIVITY_RULES: { id: string; label: string; re: RegExp }[] = [
  { id: "malai-hair-pkt", label: "ต้องมี: มาลัยรัดเกล้า", re: /(มาลัย|เกล้าผม|รัดเกล้า)/ },
  { id: "lotus-pkt", label: "ต้องมี: ดอกบัวถ่ายรูป", re: /(ดอกบัว|บัวพับ|ช่อบัว)/ },
  { id: "night-ride-rattanakosin", label: "ต้องมี: ปั่นจักรยานกลางคืน", re: /(ปั่นจักรยาน|จักรยาน|ปั่นกลางคืน|night\s*ride|ไนท์ไรด์)/i },
];

/** ชื่อสถานที่ที่ไม่ควรถูกนับเป็นหมวด (เช่น “ตลาด” ใน “ปากคลองตลาด”) */
const PLACE_NAMES = /(ปากคลองตลาด|ตลาดดอกไม้)/g;

const TH_DIGITS = "๐๑๒๓๔๕๖๗๘๙";
const TH_NUM: Record<string, number> = { สอง: 2, สาม: 3, สี่: 4, ห้า: 5, หก: 6, เจ็ด: 7, แปด: 8, เก้า: 9, สิบ: 10 };

function normDigits(t: string) {
  return t.replace(/[๐-๙]/g, (d) => String(TH_DIGITS.indexOf(d)));
}

/** ดึงงบและจำนวนคนจากทั้งข้อความ (ก่อนตัดคำ เพราะตัวเลขมักถูกเว้นวรรคแยก) */
export function parseTripNumbers(raw: string): { people?: Suggestion; budget?: Suggestion; rest: string } {
  let text = normDigits(raw);
  let budget: Suggestion | undefined;
  let people: Suggestion | undefined;

  const budgetRes = [
    /คนละ\s*(\d[\d,]*)\s*(?:บาท|฿)?/,
    /งบ[^\d\n]{0,14}?(\d[\d,]*)\s*(?:บาท|฿)?\s*(ต่อคน|\/\s*คน|ต่อหัว)?/,
    /(\d[\d,]*)\s*(?:บาท|฿)\s*(ต่อคน|\/\s*คน|ต่อหัว)/,
  ];
  for (const re of budgetRes) {
    const m = text.match(re);
    if (!m) continue;
    const amount = Number(m[1].replace(/,/g, ""));
    if (!amount) continue;
    const per = /^คนละ/.test(m[0]) || !!m[2];
    budget = { chip: "budget", label: `งบ ฿${amount.toLocaleString("en-US")}${per ? "/คน" : " ทั้งกลุ่ม"}`, because: m[0].trim(), value: amount, perPerson: per };
    text = text.replace(m[0], " ");
    break;
  }

  const pm = text.match(/(?<!ต่อ\s?)(\d{1,2})\s*(?:คน|ท่าน)(?!ละ)/) ?? text.match(new RegExp(`(${Object.keys(TH_NUM).join("|")})\\s*(?:คน|ท่าน)`));
  if (pm) {
    const n = /\d/.test(pm[1]) ? Number(pm[1]) : TH_NUM[pm[1]];
    if (n >= 1 && n <= 20) {
      people = { chip: "people", label: `${n} คน`, because: pm[0].trim(), value: n };
      text = text.replace(pm[0], " ");
    }
  } else {
    const couple = text.match(/(กับแฟน|คู่รัก|เดท|เดต)/);
    if (couple) people = { chip: "people", label: "2 คน", because: couple[0], value: 2 };
  }
  // คำลอย ๆ ที่เหลือจากการดึงตัวเลข
  text = text.replace(/(ต่อคน|ต่อหัว|งบไม่เกิน|งบประมาณ|งบ|ไม่เกิน|บาท)/g, " ");
  return { people, budget, rest: text };
}

const RULES: { chip: ChipId; label: string; re: RegExp }[] = [
  { chip: "indoorOnly", label: "ในร่มเท่านั้น", re: /(ร้อน|แดด|ในร่ม|ในอาคาร|ห้องแอร์|ติดแอร์|ฝนตก|หลบฝน)/ },
  { chip: "requireCafe", label: "ต้องมีคาเฟ่", re: /(คาเฟ่|กาแฟ|ร้านกาแฟ|ชานม|ขนมหวาน)/ },
  { chip: "photo", label: "อยากได้มุมถ่ายรูป", re: /(ถ่ายรูป|ถ่ายภาพ|รูปสวย|มุมสวย|ลงไอจี|ลงโซเชียล)/ },
  { chip: "lowWalk", label: "อยากเดินน้อย", re: /(เดินน้อย|ไม่อยากเดิน|เดินไม่ไหว|ไม่เดินเยอะ|ปวดขา|เหนื่อยง่าย|คุณยาย|คุณตา|ผู้สูงอายุ|ผู้สูงวัย|คนแก่)/ },
  { chip: "budgetSaver", label: "เน้นประหยัด", re: /(ประหยัด|งบน้อย|ราคาถูก|ไม่แพง|งบจำกัด)/ },
  { chip: "interest:craft", label: "งานคราฟต์", re: /(คราฟต์|คราฟท์|งานฝีมือ|ทำมือ|เวิร์กช็อป|เวิร์คช็อป|งานประดิษฐ์|แฮนด์เมด|handmade|DIY)/i },
  { chip: "interest:food", label: "อาหารไทย", re: /(ทำอาหาร|อาหารไทย|ของกิน|ชิม|สตรีทฟู้ด|กินข้าว|ข้าวเย็น|ข้าวเที่ยง|มื้อเย็น|มื้อเที่ยง|ร้านอาหาร)/ },
  { chip: "interest:art", label: "ศิลปะ", re: /(ศิลปะ|วาดรูป|แกลเลอรี|แกลอรี่|นิทรรศการศิลป์|อาร์ต)/ },
  { chip: "interest:culture", label: "วัฒนธรรม", re: /(วัฒนธรรม|ประเพณี|วัด|ไทยแท้)/ },
  { chip: "interest:community", label: "วิถีชุมชน", re: /(ชุมชน|ตลาด|วิถีชีวิต|คนท้องถิ่น)/ },
  { chip: "interest:history", label: "ประวัติศาสตร์", re: /(ประวัติศาสตร์|พิพิธภัณฑ์|โบราณ|เมืองเก่า)/ },
];

const NEGATION = /(ไม่ชอบ|ไม่เอา|ไม่อยาก|ไม่สน|เลี่ยง)/;
/** คำปฏิเสธที่ต้องตีความเป็นเงื่อนไขบวก เช่น “ไม่ชอบอากาศร้อน” = ในร่ม */
const NEGATION_MEANS_POSITIVE: ChipId[] = ["indoorOnly", "lowWalk", "budgetSaver"];

const FILLER = /^(อยาก|อยากจะ|ขอ|แล้วก็|และ|แล้ว|ก็|ด้วย|ครับ|ค่ะ|คะ|นะ|หน่อย|แบบ|ไป|ทำ|กิจกรรม|เที่ยว|พวกเรา|เรา|ไปกัน|พา|คน|ตอนเย็น|ตอนเช้า|ตกเย็น|กลางคืน|เดท|เดต|แฟน|ที่|ชม|\s)+$/;

export function splitSegments(text: string): string[] {
  return text
    .split(/[\s,，、.!?]+|และ|แล้วก็|แล้ว|กับ/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

export function parseNeeds(text: string): { suggestions: Suggestion[]; unparsed: string[]; excluded: Suggestion[] } {
  const suggestions: Suggestion[] = [];
  const excluded: Suggestion[] = [];
  const unparsed: string[] = [];
  const nums = parseTripNumbers(text);
  if (nums.people) suggestions.push(nums.people);
  if (nums.budget) suggestions.push(nums.budget);
  // กิจกรรมเฉพาะ: จับจากทั้งข้อความ (บางคำมีเว้นวรรค เช่น “night ride”)
  let rest = nums.rest;
  for (const r of ACTIVITY_RULES) {
    const m = rest.match(r.re);
    if (!m) continue;
    const seg = splitSegments(rest.slice(Math.max(0, m.index! - 12), m.index! + m[0].length + 12)).find((x) => x.includes(m[0].split(/\s/)[0])) ?? m[0];
    const negated = NEGATION.test(rest.slice(Math.max(0, m.index! - 8), m.index!));
    (negated ? excluded : suggestions).push({ chip: `act:${r.id}`, label: r.label, because: m[0].length > seg.length ? m[0] : seg });
    rest = rest.replace(new RegExp(r.re.source, r.re.flags.includes("g") ? r.re.flags : r.re.flags + "g"), " ");
  }
  for (const raw of splitSegments(rest)) {
    let hit = false;
    const seg = raw.replace(PLACE_NAMES, " ");
    if (seg.trim() !== raw.trim()) hit = true;
    for (const r of RULES) {
      if (!r.re.test(seg)) continue;
      hit = true;
      const negated = NEGATION.test(seg) && !NEGATION_MEANS_POSITIVE.includes(r.chip);
      const target = negated ? excluded : suggestions;
      if (!target.some((s) => s.chip === r.chip)) target.push({ chip: r.chip, label: r.label, because: seg });
    }
    if (!hit && !FILLER.test(raw) && raw.length > 1) unparsed.push(raw);
  }
  return { suggestions, unparsed, excluded };
}
