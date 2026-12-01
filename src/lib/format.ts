import type { CategoryId, LocalizedText, Locale, Price } from "./types";

export const tx = (t: LocalizedText | undefined, locale: Locale = "th") =>
  t ? (t[locale] ?? t.th) : "";

export const hhmm = (min: number) => {
  const m = Math.max(0, Math.round(min));
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
};

export const parseHHMM = (s: string) => {
  const [h, m] = s.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
};

export const baht = (n: number) => `฿${Math.round(n).toLocaleString("en-US")}`;

export const bahtRange = (min: number, max: number) =>
  min === max ? baht(min) : `${baht(min)}–${Math.round(max).toLocaleString("en-US")}`;

export const durationText = (min: number) => {
  if (min < 60) return `${min} นาที`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h} ชม. ${m} นาที` : `${h} ชม.`;
};

export const priceText = (p: Price) => {
  if (p.kind === "ask") return "สอบถามราคา";
  const unit = p.unit === "person" ? "/คน" : "/กลุ่ม";
  if (p.kind === "fixed") return p.amount === 0 ? "ฟรี" : `${baht(p.amount)}${unit}`;
  if (p.kind === "from") return `เริ่ม ${baht(p.amount)}${unit}`;
  return `${bahtRange(p.min, p.max)}${unit}`;
};

/** ราคาต่อคนต่ำสุดสำหรับใช้กรอง/จัดอันดับ (null = ไม่ทราบ) */
export const pricePerPersonMin = (p: Price, people: number): number | null => {
  if (p.kind === "ask") return null;
  const v = p.kind === "range" ? p.min : p.amount;
  return p.unit === "person" ? v : v / Math.max(1, people);
};

const DAY_SHORT = ["อา.", "จ.", "อ.", "พ.", "พฤ.", "ศ.", "ส."];
/** ข้อความเวลาเปิด/รอบ พร้อมวันหยุด */
export const scheduleText = (s: import("./types").Schedule) => {
  const closed = [0, 1, 2, 3, 4, 5, 6].filter((d) => !s.days.includes(d)).map((d) => DAY_SHORT[d]);
  const off = closed.length ? ` · ปิด ${closed.join(" ")}` : "";
  if (s.type === "ask") return `ติดต่อจองรอบกับผู้จัด${off}`;
  if (s.type === "slots") return `รอบ ${s.slots.map(hhmm).join(" · ")}${off}`;
  return `เปิด ${hhmm(s.open)}–${hhmm(s.close)}${off}`;
};

export const CATEGORY_META: Record<CategoryId, { label: string; short: string }> = {
  food: { label: "อาหารไทย", short: "อาหาร" },
  craft: { label: "งานคราฟต์", short: "คราฟต์" },
  art: { label: "ศิลปะ", short: "ศิลปะ" },
  culture: { label: "วัฒนธรรม", short: "วัฒนธรรม" },
  community: { label: "วิถีชุมชน", short: "ชุมชน" },
  history: { label: "ประวัติศาสตร์", short: "ประวัติศาสตร์" },
  cafe: { label: "คาเฟ่", short: "คาเฟ่" },
};

export const HOME_CATEGORIES: CategoryId[] = ["food", "craft", "art", "culture", "community", "history"];

/** วันที่ปัจจุบันตามเวลา Asia/Bangkok รูปแบบ YYYY-MM-DD */
export const todayBangkok = (now = new Date()) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(now);

/** นาทีนับจากเที่ยงคืนตามเวลา Asia/Bangkok */
export const nowMinutesBangkok = (now = new Date()) => {
  const [h, m] = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Bangkok", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
    .format(now)
    .split(":")
    .map(Number);
  return h * 60 + m;
};

/** เวลาเริ่มที่เร็วที่สุดถ้าเที่ยว "วันนี้": อีกอย่างน้อย 30 นาที ปัดขึ้นเป็นช่วงครึ่งชั่วโมง */
export const earliestStartToday = (now = new Date()) => Math.ceil((nowMinutesBangkok(now) + 30) / 30) * 30;

export const addDays = (iso: string, n: number) => {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + n));
  return dt.toISOString().slice(0, 10);
};

export const weekday = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
};

const TH_DAYS = ["อา.", "จ.", "อ.", "พ.", "พฤ.", "ศ.", "ส."];
const TH_DAYS_FULL = ["อาทิตย์", "จันทร์", "อังคาร", "พุธ", "พฤหัสบดี", "ศุกร์", "เสาร์"];
const TH_MONTHS = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];

export const dayShort = (iso: string) => TH_DAYS[weekday(iso)];
export const dayFull = (iso: string) => TH_DAYS_FULL[weekday(iso)];
export const dateThai = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return `${dayFull(iso)} ${d} ${TH_MONTHS[m - 1]} ${y + 543}`;
};
export const dayNum = (iso: string) => Number(iso.split("-")[2]);

export const uid = () =>
  Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
