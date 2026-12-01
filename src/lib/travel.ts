import { FIXED_LEGS, nodeById } from "@/data/places";
import type { Leg, TravelMode } from "./types";

/** ระยะบนแผนผังจำลองเป็นกิโลเมตรโดยประมาณ */
export const distanceKm = (a: string, b: string) => {
  const na = nodeById(a);
  const nb = nodeById(b);
  if (!na || !nb) return 3;
  return Math.hypot(na.x - nb.x, na.y - nb.y) / 10;
};

/**
 * หาขาเดินทางระหว่างสองจุด
 * 1) ใช้ขาเดินทางจำลองที่กำหนดไว้ (โหมดเดิน + ขนส่งสาธารณะ)
 * 2) ถ้าไม่มี ประมาณจากระยะบนแผนผัง และติดป้าย estimated
 */
export function getLeg(from: string, to: string, mode: TravelMode, lowWalk: boolean): Leg {
  if (from === to) {
    return { from, to, mode: "walk", minutes: 0, buffer: 0, cost: 0, costUnit: "person", estimated: false };
  }
  if (mode !== "taxi") {
    const fixed = FIXED_LEGS.find((l) => (l.a === from && l.b === to) || (l.a === to && l.b === from));
    if (fixed && !(lowWalk && fixed.mode === "walk" && fixed.minutes > 8)) {
      return {
        from,
        to,
        mode: fixed.mode,
        minutes: fixed.minutes,
        buffer: fixed.buffer,
        cost: fixed.cost,
        costUnit: "person",
        estimated: false,
      };
    }
  }
  const d = distanceKm(from, to);
  const walkLimit = lowWalk ? 0.4 : 0.9;
  if (mode !== "taxi" && d <= walkLimit) {
    const minutes = Math.max(3, Math.round(d * 13));
    return { from, to, mode: "walk", minutes, buffer: Math.max(3, Math.round(minutes * 0.4)), cost: 0, costUnit: "person", estimated: true };
  }
  if (mode === "taxi" || (lowWalk && d > walkLimit && d <= 1.5)) {
    return {
      from,
      to,
      mode: "taxi",
      minutes: Math.round(5 + d * 3.5),
      buffer: 8,
      cost: Math.round(35 + d * 9),
      costUnit: "group",
      estimated: true,
    };
  }
  return {
    from,
    to,
    mode: "transit",
    minutes: Math.round(6 + d * 4),
    buffer: 8,
    cost: 15 + Math.round(d * 5),
    costUnit: "person",
    estimated: true,
  };
}

export const LEG_MODE_LABEL: Record<Leg["mode"], string> = {
  walk: "เดิน",
  transit: "รถไฟฟ้า/รถเมล์",
  taxi: "แท็กซี่/รถรับจ้าง",
};

export const legCostTotal = (leg: Leg, people: number) =>
  leg.costUnit === "person" ? leg.cost * people : leg.cost;
