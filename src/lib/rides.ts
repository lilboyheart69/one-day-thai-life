// ส่งต่อไปเรียกรถในแอปที่จดทะเบียนถูกกฎหมาย (ระดับ 1: ไม่เชื่อม API ไม่รับเงิน ไม่มีค่าคอมมิชชัน)
// แอปไม่เรียกรถเอง ไม่รู้ราคาจริง — ค่าโดยสารทุกตัวเลขเป็น "ค่าประมาณ"

import { ACTIVITIES } from "@/data/activities";
import { nodeById } from "@/data/places";
import { getLeg } from "./travel";
import type { Leg } from "./types";

export interface RideProvider {
  id: "grab" | "bolt" | "lineman";
  name: string;
  url: string;
}

/** ลิงก์หน้าบริการเรียกรถทางการของแต่ละแอป (ตรวจสอบ พ.ย. 2569) — ไม่ใช่พันธมิตร */
export const RIDE_PROVIDERS: RideProvider[] = [
  { id: "grab", name: "Grab", url: "https://www.grab.com/th/transport/" },
  { id: "bolt", name: "Bolt", url: "https://bolt.eu/en-th/rides/" },
  { id: "lineman", name: "LINE MAN", url: "https://lineman.onelink.me/1N3T/2v7aseqy" },
];

export const GRAB_FARE_CHECK = "https://www.grab.com/th/en/fare-check/";

/** นาทีที่ควรกดเรียกก่อนเวลาออกเดินทาง (รอคนขับรับงาน + มาถึงจุดรับ) */
export const CALL_AHEAD_MIN = 5;
const SEATS_PER_CAR = 4;
/** เผื่อค่าธรรมเนียมการจอง/ค่าบริการต่อคัน (ค่าประมาณ) */
const BOOKING_FEE_ALLOWANCE = 25;

/** ช่วงไหนควรเสนอปุ่มเรียกรถ — ไม่เสนอทุกช่วง เพื่อไม่ให้รบกวนช่วงเดินสั้น ๆ */
export function shouldSuggestRide(leg: Leg, lowWalk: boolean): boolean {
  if (leg.minutes <= 0) return false;
  if (leg.mode === "taxi") return true;
  if (leg.mode === "transit") return leg.minutes >= 10;
  return leg.minutes >= 15 || (lowWalk && leg.minutes > 8);
}

export interface RideEndpoint {
  name: string;
  /** ที่อยู่สำหรับคัดลอกไปวางในแอป — null = ที่อยู่จำลอง */
  address: string | null;
  real: boolean;
}

/** จุดต้น/ปลาย — ใช้ได้จริงเฉพาะสถานีจริง หรือกิจกรรมที่ไม่ใช่ข้อมูลเดโม */
export function rideEndpoint(nodeId: string): RideEndpoint {
  const node = nodeById(nodeId);
  if (node?.isStartPoint) {
    const name = node.name.th;
    return { name, address: node.name.en ? `${node.name.en} (${name})` : name, real: true };
  }
  const act = ACTIVITIES.find((a) => a.node === nodeId && a.reliability !== "demo");
  if (act) return { name: act.name.th, address: act.address.th, real: true };
  const demo = ACTIVITIES.find((a) => a.node === nodeId);
  return { name: demo?.name.th ?? node?.name.th ?? nodeId, address: null, real: false };
}

export interface RideSuggestion {
  from: RideEndpoint;
  to: RideEndpoint;
  /** นาทีนับจากเที่ยงคืน */
  callAt: number;
  departAt: number;
  rideMinutes: number;
  cars: number;
  /** ค่าประมาณรวมทั้งกลุ่ม (บาท) */
  fareMin: number;
  fareMax: number;
  /** ส่งต่อได้จริงไหม (ต้นและปลายเป็นที่อยู่จริงทั้งคู่) */
  usable: boolean;
}

const round10 = (n: number) => Math.max(10, Math.round(n / 10) * 10);

export function buildRide(fromNode: string, toNode: string, departAt: number, people: number, lowWalk: boolean): RideSuggestion {
  const taxi = getLeg(fromNode, toNode, "taxi", lowWalk);
  const cars = Math.max(1, Math.ceil(people / SEATS_PER_CAR));
  const base = taxi.cost * cars;
  const from = rideEndpoint(fromNode);
  const to = rideEndpoint(toNode);
  return {
    from,
    to,
    callAt: Math.max(0, departAt - CALL_AHEAD_MIN),
    departAt,
    rideMinutes: taxi.minutes,
    cars,
    // แอปเรียกรถคิดราคาตามช่วงเวลา/ความต้องการ และอาจมีค่าธรรมเนียมการจอง จึงแสดงเป็นช่วงกว้าง ไม่ใช่ราคาเดียว
    fareMin: round10(base),
    fareMax: round10(base * 1.6 + BOOKING_FEE_ALLOWANCE * cars),
    usable: from.real && to.real,
  };
}
