import { ACTIVITIES } from "@/data/activities";
import type { Activity } from "./types";

const TH_MONTHS = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];

/** เดือนที่ผ่านไปตั้งแต่เทรนด์เริ่ม */
export function trendAgeMonths(since: string, today: string): number {
  const [y1, m1] = since.split("-").map(Number);
  const [y2, m2] = today.split("-").map(Number);
  return (y2 - y1) * 12 + (m2 - m1);
}

/** เทรนด์ที่ตรวจล่าสุดเกิน 60 วัน ถือว่าต้องตรวจใหม่ ไม่โชว์ว่า "มาแรง" */
export const TREND_STALE_DAYS = 60;

export function trendFresh(a: Activity, today: string): boolean {
  if (!a.trend) return false;
  const days = (Date.parse(today) - Date.parse(a.trend.checkedAt)) / 86_400_000;
  return days <= TREND_STALE_DAYS;
}

/** เรียงจากเทรนด์ใหม่สุดก่อน */
export function trendingActivities(today: string, list: Activity[] = ACTIVITIES): Activity[] {
  return list.filter((a) => trendFresh(a, today)).sort((x, y) => y.trend!.since.localeCompare(x.trend!.since));
}

export function sinceText(since: string): string {
  const [y, m] = since.split("-").map(Number);
  return `${TH_MONTHS[m - 1]} ${y + 543}`;
}

export function todayISO(): string {
  // เวลาไทย (UTC+7)
  return new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
}
