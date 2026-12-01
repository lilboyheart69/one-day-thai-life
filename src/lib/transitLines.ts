// อ่านผลจากตัวนำเข้า GTFS (src/data/transit.generated.json) เพื่อบอกว่าช่วงนี้ขึ้นรถสายไหน
// ครอบคลุมเฉพาะ "นั่งต่อเดียวถึง" ระหว่างจุดที่มีพิกัดจริง — ต้องต่อรถหรือสถานที่เดโมจะไม่บอกสาย

import data from "@/data/transit.generated.json";

export interface LineOption {
  mode: "bus" | "rail" | "boat";
  line: string;
  lineLong: string;
  agency: string;
  headsign: string;
  board: string;
  alight: string;
  walkToBoardMin: number;
  walkFromAlightMin: number;
  stops: number;
}

export interface TransitData {
  feed: { publisher: string; version: string; start: string; end: string } | null;
  source: { name: string; license: string; attribution: string } | null;
  generatedAt: string | null;
  anchors: string[];
  legs: Record<string, LineOption[]>;
}

const DATA = data as unknown as TransitData;

export type LineLookup =
  | { kind: "lines"; options: LineOption[] }
  | { kind: "no_direct" } // มีพิกัดจริงทั้งคู่ แต่ไม่มีสายตรง
  | { kind: "no_coords" } // สถานที่เดโม/ยังไม่มีพิกัด
  | { kind: "no_data" }; // ยังไม่ได้นำเข้า GTFS

export function lookupLines(fromNode: string, toNode: string, d: TransitData = DATA): LineLookup {
  if (!d.feed && !d.anchors.length) return { kind: "no_data" };
  if (!d.anchors.includes(fromNode) || !d.anchors.includes(toNode)) return { kind: "no_coords" };
  const options = d.legs[`${fromNode}>${toNode}`];
  return options?.length ? { kind: "lines", options } : { kind: "no_direct" };
}

const MODE_LABEL: Record<LineOption["mode"], string> = { bus: "รถเมล์สาย", rail: "รถไฟฟ้า", boat: "เรือ" };

export function lineText(o: LineOption): string {
  const name = o.mode === "bus" ? `${MODE_LABEL.bus} ${o.line}` : `${MODE_LABEL[o.mode]} ${o.line}`;
  return `${name} · ขึ้น ${o.board} → ลง ${o.alight} (${o.stops} ป้าย)`;
}

export function feedLabel(d: TransitData = DATA): string | null {
  if (!d.source) return null;
  const ver = d.feed?.version ? ` ฉบับ ${d.feed.version}` : "";
  return `ข้อมูลสาย: ${d.source.name}${ver} · ${d.source.license}`;
}

/** ฟีดหมดอายุหรือยัง (YYYYMMDD) */
export function feedExpired(today: string, d: TransitData = DATA): boolean {
  const end = d.feed?.end;
  return !!end && today.replaceAll("-", "") > end;
}
