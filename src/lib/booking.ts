import type { Activity } from "./types";

/** ไม่ต้องจองล่วงหน้า (เดินเข้าได้ในเวลาเปิด) — ไม่ต้องรอผู้จัดยืนยันรอบ */
export function isWalkIn(a: Activity): boolean {
  return !!a.changePolicy && !a.changePolicy.bookingRequired;
}
