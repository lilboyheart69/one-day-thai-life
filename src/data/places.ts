import tatData from "./tat.generated.json";
import type { ClusterId, LocalizedText } from "@/lib/types";

/**
 * จุดบนแผนผังจำลอง (ไม่ใช่พิกัดจริง) — x,y อยู่ในช่วง 0–100
 * ระยะ 1 หน่วย ≈ 0.1 กม. ใช้เพื่อประมาณเวลาเดินทางเมื่อไม่มีข้อมูลขาเดินทางเฉพาะ
 */
export interface MapNode {
  id: string;
  name: LocalizedText;
  x: number;
  y: number;
  cluster: ClusterId;
  isStartPoint?: boolean;
  /** พิกัดจริง (Wikidata / OpenStreetMap ตรวจ 1 ธ.ค. 2569) — สถานที่เดโมไม่มี */
  lat?: number;
  lng?: number;
  /** พิกัดโดยประมาณ (หาจุดแน่นอนบนแผนที่ไม่ได้) */
  approx?: true;
}

const BASE_NODES: MapNode[] = [
  // คลัสเตอร์สยาม–ปทุมวัน–ราชเทวี
  { id: "siam-bts", name: { th: "BTS สยาม", en: "BTS Siam" }, x: 62, y: 38, cluster: "siam", lat: 13.74562, lng: 100.53423, isStartPoint: true },
  { id: "stadium-bts", name: { th: "BTS สนามกีฬาแห่งชาติ", en: "BTS National Stadium" }, x: 53, y: 38, cluster: "siam", lat: 13.74651, lng: 100.52911, isStartPoint: true },
  { id: "n-leather", name: { th: "สตูดิโอเครื่องหนัง (บรรทัดทอง)" }, x: 51, y: 47, cluster: "siam" },
  { id: "n-lunch-a", name: { th: "ศูนย์อาหารในอาคาร (สามย่าน)" }, x: 56, y: 52, cluster: "siam" },
  { id: "n-cafe-a", name: { th: "คาเฟ่บ้านไม้ (ซอยจุฬาฯ)" }, x: 47, y: 58, cluster: "siam" },
  { id: "n-cafe-gallery", name: { th: "คาเฟ่แกลเลอรี (สามย่าน)" }, x: 58, y: 60, cluster: "siam" },
  { id: "n-batik", name: { th: "สตูดิโอบาติก (ราชเทวี)" }, x: 57, y: 27, cluster: "siam" },
  { id: "n-ceramic", name: { th: "สตูดิโอเซรามิก (ปทุมวัน)" }, x: 67, y: 47, cluster: "siam" },
  { id: "n-bacc", name: { th: "หอศิลป์ กทม. (BACC)", en: "BACC" }, x: 55, y: 39, cluster: "siam", lat: 13.7467, lng: 100.53022 },
  { id: "n-jim", name: { th: "บ้านจิม ทอมป์สัน", en: "Jim Thompson House" }, x: 51, y: 35, cluster: "siam", lat: 13.74923, lng: 100.52828 },
  { id: "n-cooking", name: { th: "ครัวคลาสทำอาหาร (ราชเทวี)" }, x: 60, y: 30, cluster: "siam" },
  // สตูดิโอจริงย่านพระราม 4 (ใกล้ MRT ลุมพินี) — อยู่ทางตะวันออกเฉียงใต้ของสยาม
  { id: "n-gigi", name: { th: "GIGIPAYNE Studio (พระราม 4)", en: "GIGIPAYNE Studio" }, x: 74, y: 62, cluster: "siam", lat: 13.72823, lng: 100.53962, approx: true },
  // คลัสเตอร์เมืองเก่า
  { id: "sanamchai-mrt", name: { th: "MRT สนามไชย", en: "MRT Sanam Chai" }, x: 14, y: 40, cluster: "oldtown", lat: 13.74433, lng: 100.49462, isStartPoint: true },
  { id: "n-b-walk", name: { th: "ตลาดเก่า (เมืองเก่า)" }, x: 18, y: 30, cluster: "oldtown" },
  { id: "n-b-print", name: { th: "สตูดิโอภาพพิมพ์ (เมืองเก่า)" }, x: 23, y: 37, cluster: "oldtown" },
  { id: "n-b-museum", name: { th: "หอนิทรรศการเมืองเก่า" }, x: 12, y: 33, cluster: "oldtown" },
  { id: "n-b-lunch", name: { th: "ร้านอาหารห้องแถว (เมืองเก่า)" }, x: 19, y: 36, cluster: "oldtown" },
  { id: "n-b-cafe", name: { th: "คาเฟ่ริมคลอง (เมืองเก่า)" }, x: 25, y: 29, cluster: "oldtown" },
  { id: "n-pkt", name: { th: "ปากคลองตลาด", en: "Pak Khlong Talat" }, x: 16, y: 46, cluster: "oldtown", lat: 13.74171, lng: 100.49633 },
  { id: "n-night", name: { th: "สะพานพุทธ", en: "Memorial Bridge" }, x: 18, y: 52, cluster: "oldtown", lat: 13.73928, lng: 100.49758 },
  // สถานที่จริงบนถนนสนามไชย (วัดโพธิ์ เลขที่ 2 · มิวเซียมสยาม เลขที่ 4) ใกล้ MRT สนามไชย
  { id: "n-watpho", name: { th: "วัดโพธิ์", en: "Wat Pho" }, x: 12, y: 43, cluster: "oldtown", lat: 13.74635, lng: 100.49274 },
  { id: "n-museumsiam", name: { th: "มิวเซียมสยาม", en: "Museum Siam" }, x: 15, y: 42, cluster: "oldtown", lat: 13.74399, lng: 100.49385 },
  { id: "n-supanniga", name: { th: "สุพรรณิการ์ ท่าเตียน", en: "Supanniga Tha Tien" }, x: 11, y: 44, cluster: "oldtown", lat: 13.74426, lng: 100.49178 },
  { id: "n-grandpalace-lunch", name: { th: "ย่านพระบรมมหาราชวัง (ท่าช้าง)" }, x: 10, y: 30, cluster: "oldtown" },
  // คลัสเตอร์ริมเจ้าพระยา
  { id: "wadmangkon-mrt", name: { th: "MRT วัดมังกร", en: "MRT Wat Mangkon" }, x: 34, y: 66, cluster: "riverside", lat: 13.742, lng: 100.51003, isStartPoint: true },
  { id: "n-c-silver", name: { th: "เวิร์กช็อปเครื่องเงิน (ริมน้ำ)" }, x: 29, y: 79, cluster: "riverside" },
  { id: "n-c-cafe", name: { th: "คาเฟ่โกดังริมน้ำ" }, x: 33, y: 76, cluster: "riverside" },
  { id: "n-c-market", name: { th: "ตลาดน้อย" }, x: 37, y: 73, cluster: "riverside" },
  { id: "n-c-mural", name: { th: "ซอยสตรีทอาร์ต" }, x: 30, y: 71, cluster: "riverside" },
  { id: "n-river-coffee", name: { th: "คาเฟ่ริมน้ำ (ย่านตลาดน้อย)" }, x: 36, y: 79, cluster: "riverside" },

];

/** จุดของสถานที่จริงที่นำเข้าจาก TAT Data API (ททท.) — สร้างโดย scripts/tat-import.mjs */
export const NODES: MapNode[] = [...BASE_NODES, ...(tatData.nodes as MapNode[])];

export const CLUSTERS: { id: ClusterId; name: LocalizedText; hub: string }[] = [
  { id: "siam", name: { th: "สยาม–ปทุมวัน–ราชเทวี" }, hub: "siam-bts" },
  { id: "oldtown", name: { th: "เมืองเก่า (รัตนโกสินทร์)" }, hub: "sanamchai-mrt" },
  { id: "riverside", name: { th: "ริมเจ้าพระยา–ตลาดน้อย" }, hub: "wadmangkon-mrt" },
];

/**
 * ขาเดินทางจำลองที่กำหนดเฉพาะ (ใช้ทั้งสองทิศ) — สำหรับโหมดเดิน+ขนส่งสาธารณะ
 * ตัวเลขเป็นข้อมูลเดโม ไม่ได้มาจากผู้ให้บริการเดินทางจริง
 */
export const FIXED_LEGS: {
  a: string;
  b: string;
  mode: "walk" | "transit";
  minutes: number;
  buffer: number;
  cost: number;
}[] = [
  { a: "siam-bts", b: "n-leather", mode: "transit", minutes: 12, buffer: 8, cost: 40 },
  { a: "n-leather", b: "n-lunch-a", mode: "walk", minutes: 10, buffer: 5, cost: 0 },
  { a: "n-lunch-a", b: "n-cafe-a", mode: "transit", minutes: 12, buffer: 8, cost: 35 },
  { a: "n-cafe-a", b: "siam-bts", mode: "transit", minutes: 15, buffer: 5, cost: 40 },
  { a: "n-lunch-a", b: "n-cafe-gallery", mode: "walk", minutes: 7, buffer: 3, cost: 0 },
  { a: "n-cafe-gallery", b: "siam-bts", mode: "transit", minutes: 10, buffer: 5, cost: 30 },
  { a: "siam-bts", b: "n-batik", mode: "transit", minutes: 15, buffer: 5, cost: 40 },
  { a: "n-batik", b: "n-lunch-a", mode: "transit", minutes: 16, buffer: 6, cost: 40 },
];

export const nodeById = (id: string) => NODES.find((n) => n.id === id);

