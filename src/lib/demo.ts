import { addDays, earliestStartToday, todayBangkok, weekday } from "./format";
import type { TripInput } from "./types";

export const DEMO_NOTE = "ไม่ชอบอากาศร้อน อยากทำกิจกรรมในอาคาร ทำงานคราฟต์ และแวะคาเฟ่ถ่ายรูป";

/** เสาร์ถัดไปตามเวลากรุงเทพฯ (ถ้าวันนี้เสาร์ ใช้วันนี้) */
export function nextSaturday(today = todayBangkok()) {
  const wd = weekday(today);
  return addDays(today, (6 - wd + 7) % 7);
}

/** เคสเมย์: เที่ยวคนเดียว งบ 1,500 บาท 10:00–17:00 เริ่ม BTS สยาม */
export function mayDemoInput(date = nextSaturday()): TripInput {
  return {
    date,
    start: 10 * 60,
    end: 17 * 60,
    startPoint: "siam-bts",
    endPoint: "siam-bts",
    clusterPref: "any",
    districtPref: "any",
    people: 1,
    budget: 1500,
    budgetMode: "total",
    mode: "auto",
    interests: ["craft"],
    indoorOnly: true,
    requireCafe: true,
    lowWalk: false,
    photo: true,
    includeLunch: true,
    pace: 3,
    note: DEMO_NOTE,
  };
}

/**
 * แผนเดโมสำหรับพิตช์ เน้นเวิร์กช็อป ใช้สถานที่จริงทั้ง 3 แห่ง: 2 คน งบ 2,500 บาท/คน
 * GIGIPAYNE รอบ 09:00 (พระราม 4) → MRT สายสีน้ำเงินไปสนามไชย → สุพรรณิการ์ ท่าเตียน → มาลัยรัดเกล้า ปากคลองตลาด (เดินต่อได้)
 * เริ่ม 08:30 เพื่อให้ทันรอบเช้าของสตูดิโอ (ถ้าเริ่ม 10:00 จะได้รอบ 13:00 แทน) · pace 3 ระบบจะได้ไม่เติมกิจกรรมที่ไม่ใช่เวิร์กช็อป
 */
export const DECK_NOTE = "ไปกัน 2 คน งบคนละ 2,500 อยากทำเวิร์กช็อปงานแฮนด์เมด กินอาหารไทยริมเจ้าพระยาแถวท่าเตียน แล้วไปเกล้าผมมาลัยที่ปากคลองตลาด";
export const DECK_MUSTS = ["gigipayne-studio", "supanniga-tha-tien", "malai-hair-pkt"];

export function deckDemoInput(date = nextSaturday()): TripInput {
  return {
    date,
    start: 8 * 60 + 30,
    end: 18 * 60,
    startPoint: "stadium-bts",
    endPoint: null,
    clusterPref: "any",
    districtPref: "any",
    people: 2,
    budget: 5000,
    budgetMode: "perPerson",
    mode: "auto",
    interests: ["craft", "food"],
    indoorOnly: false,
    requireCafe: false,
    lowWalk: false,
    photo: false,
    includeLunch: true,
    pace: 3,
    note: DECK_NOTE,
  };
}

/** ค่าเริ่มต้น: 2 คน งบ 1,500 บาท/คน (แผน 2 คนเป็นค่าเริ่มต้นตามกลยุทธ์คืนทุน CAC) */
export function blankInput(date = todayBangkok(), now = new Date()): TripInput {
  // ไม่ตั้งค่าเริ่มต้นเป็นเวลาที่ผ่านไปแล้ว: ถ้าวันนี้เลย 10:00 ไปแล้ว ตั้งเป็นพรุ่งนี้
  // (ผู้ใช้ยังกดเลือก "วันนี้" ได้ ระบบจะขยับเวลาเริ่มให้)
  const start = 10 * 60;
  const end = 17 * 60;
  if (date === todayBangkok(now) && earliestStartToday(now) > start) date = addDays(date, 1);
  return {
    date,
    start,
    end,
    startPoint: "siam-bts",
    endPoint: "siam-bts",
    clusterPref: "any",
    districtPref: "any",
    people: 2,
    budget: 3000,
    budgetMode: "perPerson",
    mode: "auto",
    interests: [],
    indoorOnly: false,
    requireCafe: false,
    lowWalk: false,
    photo: false,
    includeLunch: true,
    pace: 3,
    note: "",
  };
}
