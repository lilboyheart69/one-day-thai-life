// โครงข้อมูลหลักของ ONE DAY THAI LIFE
// ข้อความที่ผู้ใช้เห็นเก็บเป็น LocalizedText เพื่อรองรับการแปลภาษาในอนาคต

export type Locale = "th" | "en";
export type LocalizedText = { th: string; en?: string };

export type CategoryId =
  | "food"
  | "craft"
  | "art"
  | "culture"
  | "community"
  | "history"
  | "cafe";

export type ClusterId = "siam" | "oldtown" | "riverside" | "sukhumvit" | "silom" | "phayathai" | "north" | "east";

/** ความน่าเชื่อถือข้อมูล */
export type DataReliability = "demo" | "public" | "organizer_verified";
/** สถานะผู้จัด */
export type OrganizerStatus = "example" | "contacted" | "accepted";
/** สถานะรอบ */
export type SlotStatus = "unconfirmed" | "confirmed" | "full_or_closed";

export type Price =
  | { kind: "fixed"; amount: number; unit: "person" | "group" }
  | { kind: "range"; min: number; max: number; unit: "person" | "group" }
  | { kind: "from"; amount: number; unit: "person" | "group" } // ราคาเริ่มต้น ไม่ทราบเพดาน
  | { kind: "ask" };

export type Schedule =
  | { type: "open"; open: number; close: number; days: number[] } // นาทีนับจากเที่ยงคืน, days 0=อาทิตย์
  | { type: "slots"; slots: number[]; days: number[] }
  | { type: "ask"; days: number[] }; // ต้องจองรอบกับผู้จัด ไม่ทราบเวลา

export interface Activity {
  id: string;
  name: LocalizedText;
  categories: CategoryId[];
  cluster: ClusterId;
  /** เขตของกรุงเทพฯ (ข้อมูลเดโมเป็นเขตสมมติที่สอดคล้องกับย่าน) */
  district: string;
  area: LocalizedText;
  address: LocalizedText;
  /** พิกัดจริง — ใส่เฉพาะเมื่อมีหลักฐาน */
  coords: { lat: number; lng: number } | null;
  /** จุดบนแผนผัง */
  node: string;
  /** false = ยังไม่ยืนยันที่ตั้ง จัดเข้าแผนอัตโนมัติไม่ได้ */
  located?: boolean;
  /** การเดินทางใกล้เคียง (ข้อมูลจริง) */
  access?: { station: string | null; note: string; source?: string };
  durationMin: number;
  /** true = ผู้จัดไม่ระบุระยะเวลา ใช้ค่าประมาณเพื่อจัดแผน */
  durationEstimated?: boolean;
  /** true = แหล่งข้อมูลไม่ระบุเวลาเปิด-ปิด ใช้เวลาประมาณเพื่อจัดแผน */
  hoursEstimated?: boolean;
  /** วันที่ ททท. แก้ไขข้อมูลล่าสุด (เฉพาะข้อมูลจาก TAT Data API) */
  tatUpdatedAt?: string | null;
  /** true = ผู้จัดไม่ระบุจำนวนคน (groupMin/groupMax เป็นค่าเปิดกว้าง) */
  groupUnknown?: boolean;
  /** หมายเหตุราคา เช่น ราคาตามประเภทคลาส */
  priceNote?: LocalizedText;
  schedule: Schedule;
  price: Price;
  groupMin: number;
  groupMax: number;
  indoor: "indoor" | "outdoor" | "mixed";
  tags: ("photo" | "lowWalk" | "handsOn" | "meal" | "takeHome")[];
  reliability: DataReliability;
  organizerStatus: OrganizerStatus;
  slotStatus: SlotStatus;
  organizer: LocalizedText;
  description: LocalizedText;
  conditions: LocalizedText;
  meetingPoint: LocalizedText;
  /** นโยบายยกเลิก/เลื่อน — ใส่เฉพาะเมื่อมีแหล่งยืนยัน */
  policy: { text: LocalizedText; sourceUrl: string } | null;
  /** เงื่อนไขเปลี่ยนแปลงการจองแบบมีโครงสร้าง (ร้านกรอกตอนสมัคร) — demo=true คือนโยบายจำลอง */
  changePolicy?: ChangePolicy;
  source: { label: string; url: string | null };
  checkedAt: string | null; // YYYY-MM-DD
  contact: LocalizedText;
  /** ช่องทางจองทางการ — ใส่เฉพาะ URL ที่ตรวจสอบได้ */
  bookingUrl: string | null;
  gallery: ("workshop" | "food" | "cafe" | "temple" | "market" | "river" | "museum" | "art" | "nightride" | "lotus" | "malai")[];
  /** ภาพถ่ายจริง — ใส่เฉพาะภาพที่มีสัญญาอนุญาตเปิด (เช่น Wikimedia Commons) หรือได้รับอนุญาตจากเจ้าของ พร้อมเครดิต */
  photos?: Photo[];
  /** กิจกรรมที่มาแรงช่วงนี้ — ต้องมีแหล่งข่าวรองรับเสมอ */
  trend?: Trend;
  /** เส้นทางแนะนำแบบหลายจุด (เช่น ทริปปั่นจักรยาน) */
  route?: RideRoute;
}

export interface Photo {
  src: string;
  alt: string;
  credit: string;
  license: string;
  /** หน้าต้นฉบับที่ระบุสัญญาอนุญาต */
  page: string;
  /** ภาพตัวอย่างบรรยากาศ ไม่ใช่ภาพของสถานที่นี้ (ใช้กับกิจกรรมเดโม) — ต้องติดป้ายบอกผู้ใช้ */
  standIn?: boolean;
}

export interface RouteStop {
  name: string;
  /** ชื่อที่ใช้ค้นหาในแอปแผนที่ */
  query: string;
  /** พิกัดโดยประมาณ ใช้วาดแผนผังเท่านั้น */
  lat: number;
  lng: number;
  note?: string;
}

export interface RideRoute {
  title: string;
  stops: RouteStop[];
  /** ข้อควรรู้ตลอดเส้นทาง */
  safety: string[];
  source: { label: string; url: string | null };
}

export interface Trend {
  /** ทำไมถึงมาแรง (สรุปเอง ไม่คัดลอกข่าว) */
  reason: LocalizedText;
  /** เริ่มเป็นกระแสราว ๆ (YYYY-MM) */
  since: string;
  /** วันที่ตรวจว่ายังเป็นกระแส (YYYY-MM-DD) */
  checkedAt: string;
  tip?: LocalizedText;
  sources: { label: string; url: string }[];
}

export interface ChangePolicy {
  /** ต้องจองล่วงหน้าไหม (false = walk-in เช่น ร้านอาหาร คาเฟ่) */
  bookingRequired: boolean;
  /** แจ้งก่อนกี่ชั่วโมงจึงได้เงื่อนไขก่อนเวลาตัด */
  cutoffHours: number;
  /** เปอร์เซ็นต์คืนเงินส่วนที่ลด/ยกเลิก เมื่อแจ้งก่อนและหลังเวลาตัด */
  refundBeforePct: number;
  refundAfterPct: number;
  /** ให้คนอื่นมาแทนได้ไหม */
  substituteAllowed: boolean;
  /** เงื่อนไขเลื่อนรอบ */
  reschedule: string;
  /** ถ้าคนน้อยกว่าขั้นต่ำ ร้านทำอย่างไร */
  belowMinimum: string;
  demo: boolean;
}

export type ChangeKind = "reduce_people" | "cancel" | "reschedule";
export type ChangeStatus = "draft" | "sent" | "confirmed_demo";
export interface ChangeRequest {
  kind: ChangeKind;
  fromPeople: number;
  toPeople: number;
  requestedAt: string;
  status: ChangeStatus;
  note?: string;
}

export type TravelMode = "auto" | "walk_transit" | "taxi";

export interface TripInput {
  date: string; // YYYY-MM-DD (Asia/Bangkok)
  start: number; // นาที
  end: number; // นาที
  startPoint: string; // node id
  endPoint: string | null; // node id หรือ null = ไม่กำหนดขากลับ
  clusterPref: ClusterId | "any";
  /** เขตที่ต้องการ ("any" = ให้ระบบเลือก) */
  districtPref: string;
  people: number;
  budget: number; // รวมทั้งกลุ่ม (บาท)
  budgetMode: "total" | "perPerson";
  mode: TravelMode;
  interests: CategoryId[];
  indoorOnly: boolean;
  requireCafe: boolean;
  lowWalk: boolean;
  photo: boolean;
  includeLunch: boolean;
  pace: number; // จำนวนกิจกรรมสูงสุด 2–5
  note: string;
}

export interface Leg {
  from: string;
  to: string;
  mode: "walk" | "transit" | "taxi";
  minutes: number;
  buffer: number;
  cost: number; // ต่อคน (walk/transit) หรือ ต่อกลุ่ม (taxi) ตาม costUnit
  costUnit: "person" | "group";
  estimated: boolean; // true = ค่าประมาณจำลอง
}

export type BookingState = "none" | "channel_viewed" | "confirmed_demo";

export interface PlanItem {
  activityId: string;
  /** เวลาที่ผู้ใช้ขอเลื่อนเอง (นาที) — ถ้าไม่ระบุ ระบบจัดให้ */
  pinnedStart?: number;
  booking: BookingState;
  /** จำลองผู้จัดยกเลิกรอบนี้ */
  cancelledByOrganizer?: boolean;
  /** ปรับเวลาสำรองของขาเดินทางก่อนถึงกิจกรรมนี้ */
  bufferAdjust?: number;
  reasons?: string[];
  /** คำขอเปลี่ยนแปลงการจองกับร้าน (แยกจากสถานะแผน) */
  change?: ChangeRequest;
}

export interface Plan {
  id: string;
  title: string;
  input: TripInput;
  items: PlanItem[];
  returnBufferAdjust?: number;
  isDemo: boolean;
  savedAt: string | null;
  createdAt: string;
}

export type Warning = {
  level: "error" | "warn" | "info";
  code:
    | "slot_missed"
    | "hours_estimated"
    | "closed"
    | "over_window"
    | "budget_over"
    | "budget_unknown"
    | "group_too_small"
    | "group_too_large"
    | "price_unknown"
    | "slot_pending"
    | "slot_full"
    | "outdoor"
    | "day_closed"
    | "cancelled"
    | "wait"
    | "schedule_ask"
    | "duration_estimated"
    | "no_location";
  message: string;
  itemIndex?: number;
};

export interface TimelineEntry {
  item: PlanItem;
  activity: Activity;
  legBefore: Leg;
  legStart: number;
  arrive: number;
  start: number;
  end: number;
  wait: number;
  cost: CostLine;
  warnings: Warning[];
}

export interface CostLine {
  label: string;
  min: number | null;
  max: number | null;
  unknown: boolean;
  /** ทราบเฉพาะราคาเริ่มต้น */
  openEnded?: boolean;
  note: string;
}

export interface BudgetSummary {
  lines: CostLine[];
  knownMin: number;
  knownMax: number;
  unknownCount: number;
  unknownLabels: string[];
  status: "within" | "over" | "undetermined";
  remainingMin: number | null; // งบ − ยอดสูงสุดที่ทราบ (ถ้าตัดสินได้)
  perPersonMin: number;
  perPersonMax: number;
}

export interface Timeline {
  entries: TimelineEntry[];
  returnLeg: Leg | null;
  returnStart: number | null;
  finish: number;
  travelMin: number;
  bufferMin: number;
  budget: BudgetSummary;
  warnings: Warning[];
}
