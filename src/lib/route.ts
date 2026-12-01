import type { RideRoute, RouteStop } from "./types";

const R = 6371;
export function distKm(a: RouteStop, b: RouteStop): number {
  const toR = (d: number) => (d * Math.PI) / 180;
  const dLat = toR(b.lat - a.lat);
  const dLng = toR(b.lng - a.lng);
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(toR(a.lat)) * Math.cos(toR(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

/** ถนนจริงอ้อมกว่าเส้นตรง ~1.3 เท่า */
export const ROAD_FACTOR = 1.3;
/** ปั่นชิล ๆ กลางเมือง ~10 กม./ชม. */
export const LEISURE_KMH = 10;

export interface RouteLegInfo {
  km: number;
  min: number;
}

export function routeLegs(r: RideRoute): RouteLegInfo[] {
  return r.stops.slice(1).map((s, i) => {
    const km = distKm(r.stops[i], s) * ROAD_FACTOR;
    return { km, min: Math.max(2, Math.round((km / LEISURE_KMH) * 60)) };
  });
}

export function routeSummary(r: RideRoute) {
  const legs = routeLegs(r);
  const km = legs.reduce((s, l) => s + l.km, 0);
  const rideMin = legs.reduce((s, l) => s + l.min, 0);
  return { km: Math.round(km * 10) / 10, rideMin };
}

/** เปิดแนวเส้นทางในแอปแผนที่ (ลิงก์ธรรมดา ไม่ใช้ API) */
export function routeMapUrl(r: RideRoute): string {
  const q = (s: RouteStop) => encodeURIComponent(`${s.query} กรุงเทพ`);
  const first = r.stops[0];
  const last = r.stops[r.stops.length - 1];
  const mid = r.stops.slice(1, -1).map(q).join("%7C");
  return `https://www.google.com/maps/dir/?api=1&origin=${q(first)}&destination=${q(last)}&waypoints=${mid}&travelmode=bicycling`;
}

/** แปลงพิกัดเป็นจุดบนแผนผัง (สัดส่วนจริงโดยประมาณ ไม่ใช่แผนที่) */
export function projectStops(r: RideRoute, w: number, h: number, pad = 28) {
  const lats = r.stops.map((s) => s.lat);
  const lngs = r.stops.map((s) => s.lng);
  const [minLat, maxLat, minLng, maxLng] = [Math.min(...lats), Math.max(...lats), Math.min(...lngs), Math.max(...lngs)];
  const kx = Math.cos(((minLat + maxLat) / 2) * (Math.PI / 180));
  const spanX = (maxLng - minLng) * kx || 1e-6;
  const spanY = maxLat - minLat || 1e-6;
  const scale = Math.min((w - pad * 2) / spanX, (h - pad * 2) / spanY);
  const offX = (w - spanX * scale) / 2;
  const offY = (h - spanY * scale) / 2;
  return r.stops.map((s) => ({ x: offX + (s.lng - minLng) * kx * scale, y: h - (offY + (s.lat - minLat) * scale) }));
}
