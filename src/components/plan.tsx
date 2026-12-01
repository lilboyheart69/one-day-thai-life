"use client";
import { isWalkIn } from "@/lib/booking";

import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Bus,
  Ship,
  TrainFront,
  Car,
  CarTaxiFront,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  Footprints,
  GripVertical,
  MoreHorizontal,
  LifeBuoy,
  ListOrdered,
  Map as MapIcon,
  MessageSquareHeart,
  MapPin,
  Minus,
  Plus,
  Printer,
  RefreshCw,
  Repeat,
  Search,
  Trash2,
  Users,
  XCircle,
} from "lucide-react";
import { useMemo, useState } from "react";
import { closestCenter, DndContext, KeyboardSensor, MouseSensor, TouchSensor, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { ACTIVITIES, activityById } from "@/data/activities";
import { CLUSTERS, NODES, nodeById, type MapNode } from "@/data/places";
import { bestInsert, findAlternatives, generatePlan, hardFilter, startPointName, type Alternative } from "@/lib/engine";
import { baht, bahtRange, dateThai, durationText, hhmm, priceText, scheduleText, tx } from "@/lib/format";
import { feedbackSchema, incidentSchema } from "@/lib/schemas";
import { computeTimeline } from "@/lib/timeline";
import { assessChange, CHANGE_STATUS_LABEL, changeMessage, isBooked, rangeText } from "@/lib/changes";
import { legCostTotal } from "@/lib/travel";
import { feedExpired, feedLabel, lineText, lookupLines, type LineLookup } from "@/lib/transitLines";
import { buildRide, GRAB_FARE_CHECK, RIDE_PROVIDERS, shouldSuggestRide, type RideSuggestion } from "@/lib/rides";
import type { Activity, ChangeKind, Leg, Plan, PlanItem, Timeline, TimelineEntry, Warning } from "@/lib/types";
import { CategoryArt, primaryCategory } from "./illustrations";
import { RealMap } from "./realmap";
import { demoTools, go, useStore } from "./store";
import { Badge, Button, Chip, DemoBanner, Field, inputCls, LinkButton, RELIABILITY, ScreenHeader, Sheet, SLOT, Stepper } from "./ui";

/* ───────── helpers ───────── */

const legIcon = (m: Leg["mode"]) => (m === "walk" ? Footprints : m === "transit" ? Bus : Car);

const legText = (l: Leg, people: number) => {
  const verb = l.mode === "walk" ? "เดิน" : l.mode === "transit" ? "รถไฟฟ้า/รถเมล์" : "แท็กซี่";
  const cost = legCostTotal(l, people);
  return `${verb}${l.mode === "walk" ? "" : " "}ประมาณ ${l.minutes} นาที · เผื่อ ${l.buffer} นาที · ${cost ? baht(cost) : "฿0"}`;
};

/** เปิดเส้นทางได้เฉพาะเมื่อปลายทั้งสองเป็นสถานที่จริงที่มีที่อยู่ตรวจสอบได้ */
function routeUrl(fromNode: string, to: Activity | string): string | null {
  const from = nodeById(fromNode);
  const fromReal = from?.isStartPoint ? (from.name.en ?? from.name.th) : null;
  const fromAct = ACTIVITIES.find((a) => a.node === fromNode && a.reliability !== "demo");
  const origin = fromReal ?? (fromAct ? tx(fromAct.address) : null);
  let dest: string | null = null;
  if (typeof to === "string") {
    const n = nodeById(to);
    dest = n?.isStartPoint ? (n.name.en ?? n.name.th) : null;
  } else if (to.reliability !== "demo") dest = tx(to.address);
  if (!origin || !dest) return null;
  return `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(origin)}&destination=${encodeURIComponent(dest)}&travelmode=transit`;
}

export function planSummaryText(plan: Plan, tl: Timeline) {
  const lines = [
    `${plan.title}`,
    `${dateThai(plan.input.date)} · ${plan.input.people} คน${plan.isDemo ? " · ข้อมูลและสถานการณ์จำลอง" : ""}`,
    `เริ่ม ${startPointName(plan.input.startPoint)} ${hhmm(plan.input.start)}`,
    "",
  ];
  tl.entries.forEach((e, i) => {
    lines.push(`🚶 ${hhmm(e.legStart)} ${legText(e.legBefore, plan.input.people)}`);
    lines.push(`${i + 1}. ${hhmm(e.start)}–${hhmm(e.end)} ${tx(e.activity.name)} · ${priceText(e.activity.price)}`);
    lines.push(`   จุดนัดพบ: ${tx(e.activity.meetingPoint)}`);
  });
  if (tl.returnLeg && tl.returnStart !== null)
    lines.push(`🚶 ${hhmm(tl.returnStart)} กลับ ${startPointName(plan.input.endPoint)} · ${legText(tl.returnLeg, plan.input.people)}`);
  lines.push("");
  lines.push(
    `รวมที่ทราบ ${bahtRange(tl.budget.knownMin, tl.budget.knownMax)}${tl.budget.unknownCount ? ` + ยังไม่ทราบราคา ${tl.budget.unknownCount} รายการ` : ""} · เดินทาง ${tl.travelMin} นาที · เผื่อ ${tl.bufferMin} นาที`,
  );
  lines.push("สถานะจองแยกจากแผน: ผู้จัดเป็นผู้ยืนยันรอบและรับชำระ");
  lines.push("— ONE DAY THAI LIFE");
  return lines.join("\n");
}

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      ta.remove();
      return ok;
    } catch {
      return false;
    }
  }
}

const WARN_TONE: Record<Warning["level"], string> = {
  error: "bg-danger-bg text-danger",
  warn: "bg-warn-bg text-[#7a4a00]",
  info: "bg-cream/70 text-ink",
};

/* ───────── PlanEditor ───────── */

export function PlanEditor({
  plan,
  onChange,
  onSave,
  saved = false,
}: {
  plan: Plan;
  onChange: (p: Plan) => void;
  onSave?: (p: Plan) => void;
  saved?: boolean;
}) {
  const { logEvent, showToast } = useStore();
  const tl = useMemo(() => computeTimeline(plan), [plan]);
  const [view, setView] = useState<"timeline" | "map">("timeline");
  const [swapIdx, setSwapIdx] = useState<number | null>(null);
  const [timeIdx, setTimeIdx] = useState<number | null>(null);
  const [helpIdx, setHelpIdx] = useState<number | null>(null);
  const [bookIdx, setBookIdx] = useState<number | null>(null);
  const [cancelIdx, setCancelIdx] = useState<number | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [ride, setRide] = useState<RideSuggestion | null>(null);
  const rideFor = (leg: Leg, fromNode: string, toNode: string, depart: number) =>
    shouldSuggestRide(leg, plan.input.lowWalk) ? () => setRide(buildRide(fromNode, toNode, depart, people, plan.input.lowWalk)) : undefined;
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [replanOpen, setReplanOpen] = useState(false);
  const [change, setChange] = useState<{ kind: ChangeKind; index: number | null; toPeople: number } | null>(null);
  const [cancelPick, setCancelPick] = useState(false);

  const setItems = (items: PlanItem[]) => onChange({ ...plan, items });
  const setItem = (i: number, patch: Partial<PlanItem>) => setItems(plan.items.map((it, j) => (j === i ? { ...it, ...patch } : it)));
  const reorder = (from: number, to: number) => {
    if (from === to || to < 0 || to >= plan.items.length) return;
    const items = arrayMove(plan.items, from, to);
    // ย้ายลำดับแล้วปล่อยให้ระบบคำนวณเวลาใหม่ (ล้างเวลาที่ปักไว้ของรายการที่ยังไม่ยืนยัน)
    setItems(items.map((it) => (it.booking === "confirmed_demo" ? it : { ...it, pinnedStart: undefined })));
    showToast("ย้ายลำดับแล้ว คำนวณเวลาใหม่");
  };
  const move = (i: number, d: -1 | 1) => reorder(i, i + d);
  const sensors = useSensors(
    // กดค้าง ~0.3 วิ แล้วลาก · ถ้าปัดเร็วๆ จะเป็นการเลื่อนหน้าจอตามปกติ
    useSensor(MouseSensor, { activationConstraint: { delay: 250, tolerance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 300, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  // id ต้องคงที่เมื่อย้ายลำดับ (ไม่ผูกกับตำแหน่ง) เพื่อให้โฟกัสคีย์บอร์ดอยู่กับรายการเดิม
  const sortIds = (() => {
    const seen = new Map<string, number>();
    return tl.entries.map((e) => {
      const n = seen.get(e.activity.id) ?? 0;
      seen.set(e.activity.id, n + 1);
      return n ? `${e.activity.id}~${n}` : e.activity.id;
    });
  })();
  const nameOf = (id: string | number) => {
    const i = sortIds.indexOf(String(id));
    return i >= 0 ? tx(tl.entries[i].activity.name) : "กิจกรรม";
  };
  const posOf = (id: string | number | undefined) => (id === undefined ? 0 : sortIds.indexOf(String(id)) + 1);
  const announcements = {
    onDragStart: ({ active }: { active: { id: string | number } }) => `หยิบ ${nameOf(active.id)} ลำดับที่ ${posOf(active.id)} แล้ว ใช้ลูกศรขึ้นลงเพื่อย้าย กด Space เพื่อวาง หรือ Esc เพื่อยกเลิก`,
    onDragOver: ({ active, over }: { active: { id: string | number }; over: { id: string | number } | null }) =>
      over ? `${nameOf(active.id)} อยู่ที่ลำดับ ${posOf(over.id)} จาก ${sortIds.length}` : `${nameOf(active.id)} ไม่อยู่ในรายการ`,
    onDragEnd: ({ active, over }: { active: { id: string | number }; over: { id: string | number } | null }) =>
      over ? `วาง ${nameOf(active.id)} ที่ลำดับ ${posOf(over.id)} แล้ว` : `ยกเลิกการย้าย ${nameOf(active.id)}`,
    onDragCancel: ({ active }: { active: { id: string | number } }) => `ยกเลิกการย้าย ${nameOf(active.id)}`,
  };
  const onDragEnd = (ev: DragEndEvent) => {
    if (!ev.over) return;
    reorder(sortIds.indexOf(String(ev.active.id)), sortIds.indexOf(String(ev.over.id)));
  };
  const people = plan.input.people;
  const applyPeople = (n: number, items = plan.items) => {
    const perPerson = plan.input.budget / Math.max(1, people);
    onChange({
      ...plan,
      items,
      input: { ...plan.input, people: n, budget: plan.input.budgetMode === "perPerson" ? Math.round(perPerson * n) : plan.input.budget },
    });
  };
  const setPeople = (n: number) => {
    // มีการจองแล้วและจำนวนคนลดลง → เปิดขั้นตอนแจ้งร้านก่อน
    if (n < people && plan.items.some(isBooked)) {
      setChange({ kind: "reduce_people", index: null, toPeople: n });
      return;
    }
    const perPerson = plan.input.budget / Math.max(1, people);
    onChange({
      ...plan,
      input: { ...plan.input, people: n, budget: plan.input.budgetMode === "perPerson" ? Math.round(perPerson * n) : plan.input.budget },
    });
  };

  const errors = tl.warnings.filter((w) => w.itemIndex === undefined);
  const b = tl.budget;
  const firstCraftIdx = Math.max(
    0,
    tl.entries.findIndex((e) => e.activity.categories.includes("craft")),
  );

  return (
    <div className="space-y-4">
      {/* สรุปวัน */}
      <section className="print-plain rounded-[28px] bg-olive p-5 text-white" aria-labelledby="sum-title">
        <div className="flex flex-wrap items-center gap-2">
          <h2 id="sum-title" className="flex-1 text-lg font-bold">
            {plan.title}
          </h2>
          {saved ? (
            <Badge tone="yellow">
              <CheckCircle2 size={14} aria-hidden /> บันทึกแผนแล้ว
            </Badge>
          ) : (
            <Badge tone="outline">ยังไม่บันทึก</Badge>
          )}
        </div>
        <p className="mt-1 text-sm opacity-90">
          {dateThai(plan.input.date)} · เริ่ม {startPointName(plan.input.startPoint)}
        </p>
        <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <SumStat label="กิจกรรม" value={`${tl.entries.length} รายการ`} />
          <SumStat label="เวลา" value={`${hhmm(plan.input.start)}–${hhmm(tl.finish)}`} />
          <SumStat label="เดินทาง / เผื่อ" value={`${tl.travelMin} / ${tl.bufferMin} นาที`} />
          <SumStat label={`งบรวม (${people} คน)`} value={bahtRange(b.knownMin, b.knownMax)} />
        </dl>
        <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
          {b.status === "within" && (
            <Badge tone="yellow">อยู่ในงบ · คงเหลือ {baht(b.remainingMin ?? 0)}</Badge>
          )}
          {b.status === "over" && <Badge tone="danger">เกินงบ {baht(b.knownMin - plan.input.budget)}</Badge>}
          {b.status === "undetermined" && (
            <Badge tone="yellow">เตรียมประมาณ {bahtRange(b.perPersonMin, b.perPersonMax)}/คน</Badge>
          )}
          <span className="num opacity-90">
            {b.status === "undetermined" ? "" : `ต่อคน ${bahtRange(b.perPersonMin, b.perPersonMax)} · `}งบ {baht(plan.input.budget)}
          </span>
        </div>
        {b.unknownCount > 0 && (
          <p className="mt-2 text-xs opacity-90">
            ยอดนี้ไม่รวม {b.unknownLabels.join(", ")} — ต้องถามราคาที่ร้าน (ไม่ได้นับเป็นศูนย์)
          </p>
        )}
        <div className="mt-4 flex flex-wrap items-center gap-3 rounded-2xl bg-white/10 p-3">
          <Users size={18} aria-hidden />
          <span className="flex-1 text-sm">จำนวนผู้ร่วมทริป (มีคนไม่มา? ปรับได้ ระบบคำนวณงบและขั้นต่ำกลุ่มใหม่)</span>
          <div className="rounded-full bg-white text-ink">
            <Stepper label="จำนวนคน" value={people} min={1} max={12} onChange={setPeople} />
          </div>
        </div>
      </section>

      {plan.isDemo && saved && <DemoBanner />}

      {errors.length > 0 && (
        <ul className="space-y-2" aria-label="คำเตือนของแผน">
          {errors.map((w, i) => (
            <li key={i} className={`flex items-start gap-2 rounded-2xl px-3 py-2 text-sm font-semibold ${WARN_TONE[w.level]}`}>
              <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden /> {w.message}
            </li>
          ))}
        </ul>
      )}

      {/* สลับมุมมองบนมือถือ */}
      <div className="no-print flex gap-2 lg:hidden" role="tablist" aria-label="มุมมองแผน">
        <Chip role="tab" aria-selected={view === "timeline"} active={view === "timeline"} onClick={() => setView("timeline")}>
          <ListOrdered size={15} aria-hidden /> ไทม์ไลน์
        </Chip>
        <Chip role="tab" aria-selected={view === "map"} active={view === "map"} onClick={() => setView("map")}>
          <MapIcon size={15} aria-hidden /> แผนที่
        </Chip>
      </div>

      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-5">
        <div className={view === "map" ? "hidden lg:block" : ""}>
          {tl.entries.length > 1 && (
            <p className="no-print mb-2 flex items-center gap-1.5 text-xs text-ink-soft">
              <GripVertical size={14} aria-hidden /> กดค้างที่การ์ดแล้วลาก เพื่อสลับลำดับกิจกรรม
            </p>
          )}
          <DndContext sensors={sensors} collisionDetection={closestCenter} accessibility={{ announcements, screenReaderInstructions: { draggable: "กด Space เพื่อหยิบ แล้วใช้ลูกศรขึ้นลงเพื่อย้ายลำดับ กด Space อีกครั้งเพื่อวาง" } }} onDragStart={() => navigator.vibrate?.(15)} onDragEnd={onDragEnd}>
          <SortableContext items={sortIds} strategy={verticalListSortingStrategy}>
          <ol className="space-y-0" aria-label="ไทม์ไลน์">
            {tl.entries.map((e, i) => (
              <SortableEntry key={sortIds[i]} id={sortIds[i]}>
                {(handle) => (<>
                <LegRow
                  leg={e.legBefore}
                  start={e.legStart}
                  people={people}
                  label={i === 0 ? `จาก ${startPointName(plan.input.startPoint)}` : undefined}
                  url={routeUrl(i === 0 ? plan.input.startPoint : tl.entries[i - 1].activity.node, e.activity)}
                  onBuffer={(d) => setItem(i, { bufferAdjust: (plan.items[i].bufferAdjust ?? 0) + d })}
                  onRide={rideFor(e.legBefore, i === 0 ? plan.input.startPoint : tl.entries[i - 1].activity.node, e.activity.node, e.legStart)}
                  lines={e.legBefore.mode === "transit" ? lookupLines(i === 0 ? plan.input.startPoint : tl.entries[i - 1].activity.node, e.activity.node) : undefined}
                  date={plan.input.date}
                />
                <ActivityRow
                  e={e}
                  index={i}
                  count={tl.entries.length}
                  onSwap={() => setSwapIdx(i)}
                  onTime={() => setTimeIdx(i)}
                  onUp={() => move(i, -1)}
                  onDown={() => move(i, 1)}
                  onRemove={() => {
                    if (isBooked(plan.items[i])) {
                      setChange({ kind: "cancel", index: i, toPeople: people });
                      return;
                    }
                    const before = plan.items;
                    setItems(plan.items.filter((_, j) => j !== i));
                    showToast(`ลบ ${tx(e.activity.name)} แล้ว`, { label: "เลิกทำ", run: () => setItems(before) });
                  }}
                  onHelp={() => setHelpIdx(i)}
                  onBook={() => setBookIdx(i)}
                  onCancelFix={() => setCancelIdx(i)}
                  handle={handle}
                />
                </>)}
              </SortableEntry>
            ))}
            {tl.returnLeg && tl.returnStart !== null && (
              <li>
                <LegRow
                  leg={tl.returnLeg}
                  start={tl.returnStart}
                  people={people}
                  label={`กลับ ${startPointName(plan.input.endPoint)}`}
                  url={routeUrl(tl.entries[tl.entries.length - 1].activity.node, plan.input.endPoint!)}
                  onBuffer={(d) => onChange({ ...plan, returnBufferAdjust: (plan.returnBufferAdjust ?? 0) + d })}
                  onRide={rideFor(tl.returnLeg, tl.entries[tl.entries.length - 1].activity.node, plan.input.endPoint!, tl.returnStart)}
                  lines={tl.returnLeg.mode === "transit" ? lookupLines(tl.entries[tl.entries.length - 1].activity.node, plan.input.endPoint!) : undefined}
                  date={plan.input.date}
                />
                <div className="grid grid-cols-[56px_24px_1fr] items-center gap-2">
                  <span className="num text-right text-sm font-bold">{hhmm(tl.finish)}</span>
                  <span className="mx-auto h-3 w-3 rounded-full bg-olive" aria-hidden />
                  <span className="text-sm font-semibold">ถึง {startPointName(plan.input.endPoint)} · จบทริป</span>
                </div>
              </li>
            )}
          </ol>
          </SortableContext>
          </DndContext>
          {tl.entries.length === 0 && (
            <p className="rounded-2xl bg-cream/60 p-4 text-sm">แผนยังว่าง เพิ่มกิจกรรมหรือกด “จัดแผนใหม่”</p>
          )}
          <div className="no-print mt-4 flex flex-wrap gap-2">
            <Button variant="soft" onClick={() => setAddOpen(true)}>
              <Plus size={16} aria-hidden /> เพิ่มกิจกรรม
            </Button>
            <Button variant="soft" onClick={() => setReplanOpen(true)}>
              <RefreshCw size={16} aria-hidden /> จัดแผนใหม่
            </Button>
          </div>
        </div>
        <div className={`${view === "timeline" ? "hidden lg:block" : ""} lg:sticky lg:top-4 lg:self-start`}>
          <MapView plan={plan} tl={tl} />
        </div>
      </div>

      {/* การกระทำกับแผน */}
      <section className="no-print space-y-3 rounded-[24px] bg-surface p-4 ring-1 ring-line">
        <h2 className="text-base font-bold">แชร์แผน</h2>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="soft"
            size="sm"
            onClick={async () => showToast((await copyText(planSummaryText(plan, tl))) ? "คัดลอกสรุปทริปแล้ว" : "คัดลอกไม่สำเร็จ ลองเลือกข้อความเอง")}
          >
            <Copy size={15} aria-hidden /> คัดลอกสรุป / แชร์เป็นข้อความ
          </Button>
          <Button
            variant="soft"
            size="sm"
            onClick={() => {
              try {
                window.print();
              } catch {
                showToast("เบราว์เซอร์นี้พิมพ์ไม่ได้ ใช้คัดลอกสรุปแทน");
              }
            }}
          >
            <Printer size={15} aria-hidden /> พิมพ์แผน
          </Button>
          {demoTools() && tl.entries.length > 0 && (
            <Button variant="danger" size="sm" onClick={() => setCancelPick(true)}>
              <XCircle size={15} aria-hidden /> จำลองผู้จัดยกเลิก
            </Button>
          )}
          <Button variant="soft" size="sm" onClick={() => setFeedbackOpen(true)}>
            <MessageSquareHeart size={15} aria-hidden /> ความคิดเห็นหลังทริป
          </Button>
        </div>
        <p className="text-xs text-ink-soft">
          การแชร์เป็นข้อความให้ผู้รับอ่านได้ ลิงก์ร่วมแก้ไขต้องใช้ระบบหลังบ้านและสิทธิ์ผู้ใช้ ซึ่งยังไม่มีในเดโม
        </p>
      </section>

      {demoTools() && <GroupPrototype tl={tl} />}

      {onSave && (
        <div className="sticky-cta no-print sticky z-20 mx-auto max-w-md rounded-full bg-canvas/90 p-1 backdrop-blur">
          <Button size="lg" className="w-full" onClick={() => onSave(plan)}>
            <CheckCircle2 size={18} aria-hidden /> บันทึกแผน
          </Button>
        </div>
      )}

      {/* Sheets */}
      <SwapSheet
        plan={plan}
        index={swapIdx}
        onClose={() => setSwapIdx(null)}
        onPick={(alt) => {
          setItems(alt.items);
          setSwapIdx(null);
          showToast(`เปลี่ยนเป็น ${tx(alt.activity.name)} แล้ว`);
        }}
      />
      <TimeSheet
        entry={timeIdx !== null ? tl.entries[timeIdx] : null}
        onClose={() => setTimeIdx(null)}
        onPin={(t) => {
          if (timeIdx !== null) setItem(timeIdx, { pinnedStart: t });
          setTimeIdx(null);
        }}
      />
      <AddSheet
        open={addOpen}
        plan={plan}
        onClose={() => setAddOpen(false)}
        onAdd={(id) => {
          setItems(bestInsert(plan, id));
          setAddOpen(false);
          showToast("เพิ่มกิจกรรมแล้ว ระบบเลือกลำดับที่ชนน้อยที่สุด");
        }}
      />
      <HelpSheet
        plan={plan}
        entry={helpIdx !== null ? tl.entries[helpIdx] : null}
        onClose={() => setHelpIdx(null)}
        onFindAlt={() => {
          const i = helpIdx;
          setHelpIdx(null);
          if (i !== null) setCancelIdx(i);
        }}
        onChangeRequest={(kind) => {
          const i = helpIdx;
          setHelpIdx(null);
          setChange({ kind, index: kind === "reduce_people" ? null : i, toPeople: Math.max(1, people - 1) });
        }}
      />
      <ChangeSheet
        key={change ? `${change.kind}-${change.index}` : "none"}
        plan={plan}
        tl={tl}
        state={change}
        onClose={() => setChange(null)}
        onState={setChange}
        onApply={(items, newPeople) => {
          if (newPeople !== undefined && newPeople !== people) applyPeople(newPeople, items);
          else setItems(items);
        }}
        onFindAlt={(i) => {
          setChange(null);
          setCancelIdx(i);
        }}
        onReschedule={(i) => {
          setChange(null);
          setTimeIdx(i);
        }}
      />
      <BookingSheet
        entry={bookIdx !== null ? tl.entries[bookIdx] : null}
        people={people}
        date={plan.input.date}
        onClose={() => setBookIdx(null)}
        onViewed={() => {
          if (bookIdx === null) return;
          const a = tl.entries[bookIdx].activity;
          logEvent({ type: "view_booking_channel", activityId: a.id, planId: plan.id, demo: a.reliability === "demo" });
          if (plan.items[bookIdx].booking === "none") setItem(bookIdx, { booking: "channel_viewed" });
        }}
        onConfirmDemo={() => {
          if (bookIdx === null) return;
          const a = tl.entries[bookIdx].activity;
          logEvent({ type: "organizer_confirmed_demo", activityId: a.id, planId: plan.id, demo: true });
          setItem(bookIdx, { booking: "confirmed_demo", pinnedStart: tl.entries[bookIdx].start });
          setBookIdx(null);
          showToast("บันทึกสถานะ “ผู้จัดยืนยัน (จำลอง)” แล้ว");
        }}
      />
      <RideSheet
        ride={ride}
        onClose={() => setRide(null)}
        onHandoff={(provider) => logEvent({ type: "ride_handoff", provider, planId: plan.id, demo: plan.isDemo })}
      />
      <CancelSheet
        plan={plan}
        index={cancelIdx}
        onClose={() => setCancelIdx(null)}
        onPick={(alt) => {
          setItems(alt.items);
          setCancelIdx(null);
          showToast(`ใช้ ${tx(alt.activity.name)} แทนแล้ว`);
        }}
      />
      <Sheet open={cancelPick} onClose={() => setCancelPick(false)} title="จำลองผู้จัดยกเลิก — เลือกกิจกรรม">
        <p className="mb-3 text-sm text-ink-soft">สถานการณ์จำลองสำหรับเดโม ไม่มีการแจ้งผู้จัดจริง</p>
        <div className="space-y-2">
          {tl.entries.map((e, i) => (
            <button
              key={i}
              type="button"
              autoFocus={i === firstCraftIdx}
              onClick={() => {
                setItem(i, { cancelledByOrganizer: true });
                setCancelPick(false);
                setCancelIdx(i);
              }}
              className="flex w-full items-center gap-3 rounded-[20px] bg-cream/60 p-3 text-left"
            >
              <span className="num text-sm font-bold">{hhmm(e.start)}</span>
              <span className="flex-1 font-semibold">{tx(e.activity.name)}</span>
            </button>
          ))}
        </div>
      </Sheet>
      <Sheet open={replanOpen} onClose={() => setReplanOpen(false)} title="จัดแผนใหม่">
        <p className="text-sm">
          ระบบจะจัดแผนใหม่จากเงื่อนไขเดิม โดยเก็บกิจกรรมที่ผู้จัดยืนยันแล้วไว้ที่เวลาเดิม รายการอื่นอาจถูกเปลี่ยน
        </p>
        <div className="mt-4 flex gap-2">
          <Button variant="soft" className="flex-1" onClick={() => setReplanOpen(false)}>
            ยกเลิก
          </Button>
          <Button
            className="flex-1"
            onClick={() => {
              const keep = plan.items
                .map((it, i) => ({ it, i }))
                .filter(({ it }) => it.booking === "confirmed_demo")
                .map(({ it, i }) => ({ ...it, pinnedStart: tl.entries[i]?.start }));
              const exclude = plan.items.filter((it) => it.cancelledByOrganizer).map((it) => it.activityId);
              const r = generatePlan(plan.input, { mustInclude: keep, exclude });
              setReplanOpen(false);
              if (r.plan) {
                setItems(r.plan.items);
                showToast("จัดแผนใหม่แล้ว");
              } else showToast("ยังจัดแผนใหม่ไม่ได้: " + (r.diagnosis.blockers[0] ?? "เงื่อนไขไม่ผ่าน"));
            }}
          >
            จัดใหม่
          </Button>
        </div>
      </Sheet>
      <FeedbackSheet open={feedbackOpen} planId={plan.id} onClose={() => setFeedbackOpen(false)} />
    </div>
  );
}

function SumStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-white/10 p-3">
      <dt className="text-xs opacity-80">{label}</dt>
      <dd className="num text-[15px] font-bold">{value}</dd>
    </div>
  );
}

function LegRow({
  leg,
  start,
  people,
  label,
  url,
  onBuffer,
  onRide,
  lines,
  date,
}: {
  leg: Leg;
  start: number;
  people: number;
  label?: string;
  url: string | null;
  onBuffer: (d: number) => void;
  onRide?: () => void;
  lines?: LineLookup;
  date?: string;
}) {
  const Icon = legIcon(leg.mode);
  // สองกิจกรรมอยู่ที่เดียวกัน: ไม่ต้องแสดงเวลาเดินทาง 0 นาที ให้ดูเหมือนบั๊ก
  if (leg.minutes === 0 && leg.buffer === 0 && leg.cost === 0 && !label)
    return (
      <div className="grid grid-cols-[56px_24px_1fr] gap-2">
        <span />
        <div className="flex justify-center" aria-hidden>
          <div className="w-0 border-l-2 border-dashed border-gold" />
        </div>
        <p className="my-1 flex items-center gap-1.5 px-3 text-xs text-ink-soft">
          <MapPin size={13} className="text-olive" aria-hidden /> อยู่ที่เดียวกัน · ทำต่อได้เลย
          <button type="button" onClick={() => onBuffer(5)} className="ml-1 min-h-9 whitespace-nowrap rounded-full bg-cream/60 px-2.5 text-[11px] font-semibold text-ink">
            + เผื่อเวลา 5 นาที
          </button>
        </p>
      </div>
    );
  return (
    <div className="grid grid-cols-[56px_24px_1fr] gap-2">
      <span className="num pt-3 text-right text-xs text-ink-soft">{hhmm(start)}</span>
      <div className="flex justify-center" aria-hidden>
        <div className="w-0 border-l-2 border-dashed border-gold" />
      </div>
      <div className="my-1.5 flex min-w-0 flex-wrap items-center gap-2 rounded-2xl bg-cream/50 px-3 py-2 text-sm">
        <Icon size={16} className="text-olive" aria-hidden />
        <span className="flex-1">
          {label && <span className="font-semibold">{label} · </span>}
          {legText(leg, people)}
          {leg.estimated && <span className="text-xs text-ink-soft"> (ค่าประมาณจำลอง)</span>}
        </span>
        {lines && <LineInfo lines={lines} date={date} />}
        <span className="no-print flex flex-wrap items-center gap-1">
          <button type="button" aria-label="ลดเวลาเผื่อ 5 นาที" onClick={() => onBuffer(-5)} disabled={leg.buffer <= 0} className="flex h-11 w-11 items-center justify-center rounded-full bg-surface disabled:opacity-40">
            <Minus size={14} aria-hidden />
          </button>
          <button type="button" aria-label="เพิ่มเวลาเผื่อ 5 นาที" onClick={() => onBuffer(5)} className="flex h-11 w-11 items-center justify-center rounded-full bg-surface">
            <Plus size={14} aria-hidden />
          </button>
          {url ? (
            <a href={url} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-1 rounded-full bg-surface px-3 text-xs font-semibold">
              เปิดเส้นทาง <ExternalLink size={12} aria-hidden />
            </a>
          ) : (
            <span className="rounded-full bg-surface px-2 py-1 text-[11px] text-ink-soft">เส้นทางจำลอง</span>
          )}
          {onRide && (
            <button type="button" onClick={onRide} className="inline-flex min-h-11 items-center gap-1 rounded-full bg-yellow px-3 text-xs font-semibold text-ink">
              <CarTaxiFront size={14} aria-hidden /> เรียกรถ
            </button>
          )}
        </span>
      </div>
    </div>
  );
}

/** สถานะเดียวต่อการ์ด เรียงตามความสำคัญ: ยกเลิก > รอเปลี่ยน > ยืนยันแล้ว > ดูช่องทางแล้ว > ยังไม่จอง */
function cardStatus({ item, activity: a }: TimelineEntry): { label: string; tone: "danger" | "warn" | "ok" | "cream" | "outline" } {
  if (item.cancelledByOrganizer) return { label: "ผู้จัดยกเลิกรอบนี้", tone: "danger" };
  if (item.change?.status === "sent") return { label: `${CHANGE_KIND_SHORT[item.change.kind]} · รอร้านตอบ`, tone: "warn" };
  if (a.slotStatus === "full_or_closed") return { label: SLOT.full_or_closed.label, tone: "danger" };
  if (item.change?.status === "confirmed_demo") return { label: `${CHANGE_KIND_SHORT[item.change.kind]} · ร้านยืนยันแล้ว (จำลอง)`, tone: "ok" };
  if (item.booking === "confirmed_demo") return { label: "ผู้จัดยืนยันรอบแล้ว (จำลอง)", tone: "ok" };
  if (isWalkIn(a)) return { label: "ไม่ต้องจอง · ไปได้เลย", tone: "ok" };
  if (item.booking === "channel_viewed") return { label: "ดูช่องทางจองแล้ว · รอผู้จัดยืนยัน", tone: "cream" };
  return a.slotStatus === "confirmed" ? { label: "ยังไม่ได้จอง", tone: "outline" } : { label: "ยังไม่ได้จอง · รอบยังไม่ยืนยัน", tone: "warn" };
}

function ActivityRow({
  e,
  index,
  count,
  onSwap,
  onTime,
  onUp,
  onDown,
  onRemove,
  onHelp,
  onBook,
  onCancelFix,
  handle,
}: {
  handle?: DragHandle;
  e: TimelineEntry;
  index: number;
  count: number;
  onSwap: () => void;
  onTime: () => void;
  onUp: () => void;
  onDown: () => void;
  onRemove: () => void;
  onHelp: () => void;
  onBook: () => void;
  onCancelFix: () => void;
}) {
  const a = e.activity;
  const [why, setWhy] = useState(false);
  const [manage, setManage] = useState(false);
  const hasErr = e.warnings.some((w) => w.level === "error");
  const status = cardStatus(e);
  const act = (fn: () => void) => () => {
    setManage(false);
    fn();
  };
  return (
    <div className="grid grid-cols-[56px_24px_1fr] gap-2">
      <div className="pt-4 text-right">
        <p className="num text-sm font-bold">{hhmm(e.start)}</p>
        <p className="num text-xs text-ink-soft">{hhmm(e.end)}</p>
      </div>
      <div className="flex flex-col items-center" aria-hidden>
        <span className={`mt-4 flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold ${hasErr ? "bg-danger text-white" : "bg-orange text-ink"}`}>
          {index + 1}
        </span>
        <div className="w-0 flex-1 border-l-2 border-dashed border-gold" />
      </div>
      <article
        {...(handle && count > 1 ? pointerOnly(handle.listeners) : {})}
        onContextMenu={handle && count > 1 ? (ev) => ev.preventDefault() : undefined}
        className={`print-plain my-1 min-w-0 rounded-[24px] bg-surface p-4 ring-1 transition-[transform,box-shadow] ${handle && count > 1 ? "select-none [-webkit-touch-callout:none]" : ""} ${handle?.dragging ? "scale-[1.02] shadow-2xl ring-2 ring-orange" : ""} ${hasErr ? "ring-danger/50" : "ring-line"}`}
      >
        <div className="flex gap-3">
          {a.photos?.[0] ? (
            // eslint-disable-next-line @next/next/no-img-element -- static export, ภาพจาก Commons
            <img src={a.photos[0].src} alt="" loading="lazy" className="h-11 w-11 shrink-0 rounded-xl object-cover" />
          ) : (
            <CategoryArt cat={primaryCategory(a)} size={44} />
          )}
          <div className="min-w-0 flex-1">
            <div className="flex items-start gap-1">
              <a href={`#activity-${a.id}`} className="flex min-h-11 flex-1 items-center rounded-lg font-bold leading-snug hover:underline">
                {tx(a.name)}
              </a>
              {handle && count > 1 && (
                <button
                  type="button"
                  ref={handle.ref}
                  {...handle.attributes}
                  onKeyDown={handle.listeners?.onKeyDown as React.KeyboardEventHandler | undefined}
                  aria-label={`ลากเพื่อย้าย ${tx(a.name)} (ลำดับที่ ${index + 1})`}
                  className="no-print -mr-2 -mt-1 flex h-11 w-11 shrink-0 cursor-grab touch-none items-center justify-center rounded-full text-ink-soft hover:bg-cream active:cursor-grabbing"
                >
                  <GripVertical size={20} aria-hidden />
                </button>
              )}
            </div>
            <p className="text-xs text-ink-soft">
              {tx(a.area)} · {durationText(a.durationMin)} · <span className="num font-semibold text-ink">{priceText(a.price)}</span>
            </p>
          </div>
        </div>
        <div className="mt-2 flex flex-wrap gap-1.5">
          <Badge tone={RELIABILITY[a.reliability].tone}>{RELIABILITY[a.reliability].label}</Badge>
          <Badge tone={status.tone}>{status.label}</Badge>
        </div>
        {e.warnings.length > 0 && (
          <ul className="mt-2 space-y-1.5">
            {e.warnings.map((w, i) => (
              <li key={i} className={`flex flex-wrap items-center gap-2 rounded-xl px-2.5 py-1.5 text-xs font-semibold ${WARN_TONE[w.level]}`}>
                <AlertTriangle size={13} aria-hidden />
                <span className="flex-1">{w.message}</span>
                {(w.code === "slot_missed" || w.code === "closed") && (
                  <button type="button" onClick={onTime} className="min-h-9 rounded-full bg-surface px-3 text-ink underline-offset-2 hover:underline">
                    เปลี่ยนเวลา
                  </button>
                )}
                {["slot_full", "group_too_small", "group_too_large", "day_closed", "outdoor"].includes(w.code) && (
                  <button type="button" onClick={onSwap} className="min-h-9 rounded-full bg-surface px-3 text-ink">
                    เปลี่ยนกิจกรรม
                  </button>
                )}
                {w.code === "price_unknown" && (
                  <button type="button" onClick={onSwap} className="min-h-9 rounded-full bg-surface px-3 text-ink">
                    ดูตัวเลือกที่มีราคา
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
        {e.item.reasons && e.item.reasons.length > 0 && (
          <div className="mt-2">
            <button type="button" aria-expanded={why} onClick={() => setWhy(!why)} className="min-h-9 text-xs font-semibold text-orange-ink">
              {why ? "ซ่อนเหตุผล" : "ทำไมระบบเลือก"}
            </button>
            {why && (
              <ul className="mt-1 list-disc space-y-0.5 pl-5 text-xs text-ink-soft">
                {e.item.reasons.map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
            )}
          </div>
        )}
        <p className="mt-2 text-xs text-ink-soft">จุดนัดพบ: {tx(a.meetingPoint)}</p>
        <div className="no-print mt-3 flex flex-wrap gap-1.5">
          {e.item.cancelledByOrganizer ? (
            <button type="button" onClick={onCancelFix} className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-danger px-4 text-xs font-semibold text-white">
              <RefreshCw size={14} aria-hidden /> หาแผนทดแทน
            </button>
          ) : (
            !isWalkIn(a) && (
              <button type="button" onClick={onBook} className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-olive px-4 text-xs font-semibold text-white">
                <ExternalLink size={14} aria-hidden /> {e.item.booking === "none" ? `ส่งต่อการจอง${a.bookingUrl ? "" : " (เดโม)"}` : "ดูสถานะการจอง"}
              </button>
            )
          )}
          <SmallAction onClick={() => setManage(true)} icon={<MoreHorizontal size={14} />} label="จัดการ" aria={`จัดการ ${tx(a.name)}`} />
        </div>
        <Sheet open={manage} onClose={() => setManage(false)} title={tx(a.name)}>
          <div className="grid gap-2">
            <ManageItem icon={<Repeat size={18} />} label="เปลี่ยนเป็นกิจกรรมอื่น" onClick={act(onSwap)} />
            <ManageItem icon={<Clock size={18} />} label="เลื่อนเวลา" onClick={act(onTime)} />
            {count > 1 && (
              <div className="grid grid-cols-2 gap-2">
                <ManageItem icon={<ArrowUp size={18} />} label="ย้ายขึ้น" onClick={act(onUp)} disabled={index === 0} aria={`ย้าย ${tx(a.name)} ขึ้น`} />
                <ManageItem icon={<ArrowDown size={18} />} label="ย้ายลง" onClick={act(onDown)} disabled={index === count - 1} aria={`ย้าย ${tx(a.name)} ลง`} />
              </div>
            )}
            <ManageItem icon={<LifeBuoy size={18} />} label="ติดต่อ/ช่วยเหลือ" onClick={act(onHelp)} />
            <ManageItem icon={<Trash2 size={18} />} label="ลบออกจากแผน" onClick={act(onRemove)} danger aria={`ลบ ${tx(a.name)}`} />
          </div>
        </Sheet>
      </article>
    </div>
  );
}

type DragHandle = {
  ref: (el: HTMLElement | null) => void;
  attributes: React.HTMLAttributes<HTMLElement>;
  listeners: Record<string, unknown> | undefined;
  dragging: boolean;
};

/** ปุ่มคีย์บอร์ดใช้เฉพาะที่จุดจับ ไม่ให้ Space/Enter บนปุ่มในการ์ดไปเริ่มการลาก */
function pointerOnly(l: Record<string, unknown> | undefined) {
  if (!l) return {};
  const rest = { ...l };
  delete rest.onKeyDown;
  return rest;
}

function SortableEntry({ id, children }: { id: string; children: (h: DragHandle) => React.ReactNode }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id });
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition, zIndex: isDragging ? 20 : undefined, position: "relative" }}
    >
      {children({ ref: setActivatorNodeRef, attributes: attributes as React.HTMLAttributes<HTMLElement>, listeners, dragging: isDragging })}
    </li>
  );
}

function ManageItem({ onClick, icon, label, disabled, danger, aria }: { onClick: () => void; icon: React.ReactNode; label: string; disabled?: boolean; danger?: boolean; aria?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={aria}
      className={`flex min-h-12 items-center gap-3 rounded-2xl px-4 text-left text-sm font-semibold ring-1 ring-line disabled:opacity-40 ${danger ? "text-danger" : ""}`}
    >
      <span aria-hidden>{icon}</span>
      {label}
    </button>
  );
}

function SmallAction({ onClick, icon, label, disabled, aria }: { onClick: () => void; icon: React.ReactNode; label: string; disabled?: boolean; aria?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={aria}
      className="inline-flex min-h-11 items-center gap-1 rounded-full bg-cream/70 px-3 text-xs font-semibold disabled:opacity-40"
    >
      <span aria-hidden>{icon}</span>
      {label}
    </button>
  );
}

type MapPt = { id: string; label: string; n: MapNode };

/* ───────── แผนผังเส้นทาง ───────── */

function MapView({ plan, tl }: { plan: Plan; tl: Timeline }) {
  const pts = [
    { id: plan.input.startPoint, label: "S" },
    ...tl.entries.map((e, i) => ({ id: e.activity.node, label: String(i + 1) })),
    ...(plan.input.endPoint && tl.entries.length ? [{ id: plan.input.endPoint, label: "E" }] : []),
  ]
    .map((p) => ({ ...p, n: nodeById(p.id)! }))
    .filter((p) => p.n);
  const legs = [...tl.entries.map((e) => e.legBefore), ...(tl.returnLeg ? [tl.returnLeg] : [])];
  // แผนที่จริงแสดงเฉพาะจุดที่มีพิกัดจริง; สถานที่เดโมไม่มีพิกัดจึงบอกไว้ใต้แผนที่แทนการเดาตำแหน่ง
  const geo = pts.filter((p) => p.n.lat != null && p.n.lng != null);
  const noGeo = pts.filter((p) => p.n.lat == null || p.n.lng == null);
  const real = geo.some((p) => p.label !== "S" && p.label !== "E");
  const at = (p: MapPt) => [p.n.lng!, p.n.lat!] as [number, number];
  // ช่วงที่ข้ามสถานที่เดโม ลากเส้นต่อระหว่างจุดจริงที่อยู่ติดกัน เส้นทางจะได้ไม่ขาด
  const gaps = geo.slice(1).flatMap((p, i) => (pts.indexOf(p) - pts.indexOf(geo[i]) > 1 ? [{ from: at(geo[i]), to: at(p), walk: false }] : []));
  const approx = geo.filter((p) => p.n.approx);
  const ll = (p: MapPt) => `${p.n.lat},${p.n.lng}`;
  const gmaps = real
    ? `https://www.google.com/maps/dir/?api=1&origin=${ll(geo[0])}&destination=${ll(geo[geo.length - 1])}${geo.length > 2 ? `&waypoints=${geo.slice(1, -1).map(ll).join("|")}` : ""}`
    : null;
  return (
    <section className="space-y-2" aria-labelledby="map-title">
      <div className="flex items-center gap-2">
        <h2 id="map-title" className="flex-1 text-base font-bold">
          {real ? "แผนที่เส้นทาง" : "แผนผังเส้นทาง"}
        </h2>
        {real ? <Badge tone="ok">แผนที่จริง</Badge> : <Badge tone="warn">แผนผังจำลอง ไม่ใช่แผนที่จริง</Badge>}
      </div>
      {real ? (
        <>
          <RealMap
            pins={geo.map((p) => ({ label: p.label, lat: p.n.lat!, lng: p.n.lng!, approx: p.n.approx, end: p.label === "S" || p.label === "E" }))}
            legs={legs.flatMap((l) => {
              const a = nodeById(l.from), b = nodeById(l.to);
              return a?.lat != null && b?.lat != null ? [{ from: [a.lng!, a.lat] as [number, number], to: [b.lng!, b.lat] as [number, number], walk: l.mode === "walk" }] : [];
            }).concat(gaps)}
            gmaps={gmaps!}
          />
        </>
      ) : (() => {
        // ขอบเขตแผนผังปรับตามจุดในแผน (สถานที่จริงอาจอยู่ไกลกว่าย่านเดโม)
        const xs = pts.map((p) => p.n.x);
        const ys = pts.map((p) => p.n.y);
        const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
        const span = Math.max(30, maxX - minX, maxY - minY);
        const k = span / 100; // สเกลขนาดหมุดและตัวอักษร
        const pad = 10 * k;
        const vx = (minX + maxX) / 2 - span / 2 - pad, vy = (minY + maxY) / 2 - span / 2 - pad, vs = span + pad * 2;
        const inView = (x: number, y: number) => x >= vx && x <= vx + vs && y >= vy && y <= vy + vs;
        return (
          <svg viewBox={`${vx} ${vy} ${vs} ${vs}`} className="w-full rounded-[24px] bg-surface ring-1 ring-line" role="img" aria-label={`แผนผังจำลองของ ${pts.length} จุดในแผน`}>
            <rect x={vx} y={vy} width={vs} height={vs} fill="#fffcf7" />
            {CLUSTERS.map((c) => {
              const hub = nodeById(c.hub)!;
              if (!inView(hub.x, hub.y)) return null;
              return (
                <text key={c.id} x={hub.x} y={hub.y - 7 * k} fontSize={3 * k} textAnchor="middle" fill="#a69056">
                  {tx(c.name)}
                </text>
              );
            })}
            {NODES.filter((n) => n.isStartPoint && inView(n.x, n.y)).map((n) => (
              <rect key={n.id} x={n.x - 1.2 * k} y={n.y - 1.2 * k} width={2.4 * k} height={2.4 * k} fill="#a69056" opacity=".5" />
            ))}
            {legs.map((l, i) => {
              const a = nodeById(l.from);
              const b = nodeById(l.to);
              if (!a || !b) return null;
              return (
                <line
                  key={i}
                  x1={a.x}
                  y1={a.y}
                  x2={b.x}
                  y2={b.y}
                  stroke={l.mode === "walk" ? "#e87a28" : "#5b5427"}
                  strokeWidth={0.9 * k}
                  strokeDasharray={l.mode === "walk" ? `${1.5 * k} ${1.2 * k}` : undefined}
                />
              );
            })}
            {pts.map((p, i) => (
              <g key={i}>
                <circle cx={p.n.x} cy={p.n.y} r={3.2 * k} fill={p.label === "S" || p.label === "E" ? "#5b5427" : "#e87a28"} stroke="#fff" strokeWidth={0.8 * k} />
                <text x={p.n.x} y={p.n.y + 1.1 * k} fontSize={3 * k} textAnchor="middle" fill={p.label === "S" || p.label === "E" ? "#fff" : "#29271e"} fontWeight="700">
                  {p.label === "E" && pts[0].id === p.id ? "" : p.label}
                </text>
              </g>
            ))}
          </svg>
        );
      })()}
      {real ? (
        <p className="text-[11px] text-ink-soft">เส้นโค้งแสดงลำดับการเดินทาง ไม่ใช่เส้นถนนจริง · กดปุ่ม Google Maps เพื่อดูเส้นทางจริง</p>
      ) : (
        <p className="flex flex-wrap gap-3 text-xs text-ink-soft">
          <span className="inline-flex items-center gap-1">
            <span className="inline-block h-0 w-5 border-t-2 border-dashed border-orange" aria-hidden /> เดิน
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="inline-block h-0 w-5 border-t-2 border-olive" aria-hidden /> รถไฟฟ้า/รถเมล์/แท็กซี่
          </span>
          <span>S = จุดเริ่มต้น</span>
        </p>
      )}
      <ul className="space-y-1 text-sm">
        {tl.entries.map((e, i) => (
          <li key={i} className="flex gap-2">
            <span className="num w-5 font-bold text-orange-ink">{i + 1}</span>
            <span className="flex-1">
              {tx(e.activity.name)} <span className="text-ink-soft">· {nodeById(e.activity.node)?.name.th}</span>
            </span>
          </li>
        ))}
      </ul>
      <p className="text-xs text-ink-soft">
        {real
          ? `พิกัดจาก Wikidata และ OpenStreetMap${approx.length ? ` · จุด ${approx.map((p) => p.label).join(", ")} (ขอบประ) เป็นตำแหน่งโดยประมาณ ตรวจที่อยู่ก่อนไป` : ""}${noGeo.length ? ` · จุด ${noGeo.map((p) => p.label).join(", ")} เป็นสถานที่เดโม ยังไม่มีพิกัดจริง จึงไม่แสดงบนแผนที่` : ""}`
          : "ตำแหน่งบนแผนผังใช้แสดงลำดับและระยะโดยประมาณเท่านั้น ปุ่ม “เปิดเส้นทาง” ใช้ได้เฉพาะช่วงที่ทั้งสองปลายมีที่อยู่ตรวจสอบได้"}
      </p>
    </section>
  );
}

/* ───────── Sheets ───────── */

function AltCard({ alt, onPick, cta }: { alt: Alternative; onPick: () => void; cta: string }) {
  const sign = (n: number, unit: string, money = false) =>
    n === 0 ? `เท่าเดิม` : `${n > 0 ? "+" : "−"}${money ? baht(Math.abs(n)) : `${Math.abs(n)} ${unit}`}`;
  const errs = alt.timeline.warnings.filter((w) => w.level === "error");
  return (
    <div className={`rounded-[20px] p-3 ring-1 ${alt.ok ? "bg-surface ring-line" : "bg-danger-bg/40 ring-danger/30"}`}>
      <div className="flex items-start gap-3">
        <CategoryArt cat={primaryCategory(alt.activity)} size={40} />
        <div className="min-w-0 flex-1">
          <p className="font-bold leading-snug">{tx(alt.activity.name)}</p>
          <p className="text-xs text-ink-soft">
            {tx(alt.activity.area)} · {priceText(alt.activity.price)} · {durationText(alt.activity.durationMin)}
          </p>
        </div>
      </div>
      <dl className="num mt-2 grid grid-cols-3 gap-1.5 text-center text-xs">
        <div className="rounded-xl bg-cream/60 p-1.5">
          <dt className="text-ink-soft">เวลาเริ่ม</dt>
          <dd className="font-bold">{sign(alt.startShift, "นาที")}</dd>
        </div>
        <div className="rounded-xl bg-cream/60 p-1.5">
          <dt className="text-ink-soft">ค่าใช้จ่าย</dt>
          <dd className="font-bold">{alt.activity.price.kind === "ask" ? "ไม่ทราบ" : sign(alt.deltaCost, "", true)}</dd>
        </div>
        <div className="rounded-xl bg-cream/60 p-1.5">
          <dt className="text-ink-soft">เดินทาง+เผื่อ</dt>
          <dd className="font-bold">{sign(alt.deltaTravel, "นาที")}</dd>
        </div>
      </dl>
      <p className="num mt-1.5 text-xs text-ink-soft">
        จบทริป {hhmm(alt.timeline.finish)} · รวม {bahtRange(alt.timeline.budget.knownMin, alt.timeline.budget.knownMax)}
        {alt.timeline.budget.status === "over" ? " · เกินงบ" : alt.timeline.budget.status === "undetermined" ? " · มีรายการต้องถามราคา" : ""}
      </p>
      {errs.length > 0 && <p className="mt-1 text-xs font-semibold text-danger">{errs.map((e) => e.message).join(" · ")}</p>}
      <Button size="sm" variant={alt.ok ? "primary" : "outline"} className="mt-2 w-full" onClick={onPick}>
        {alt.ok ? cta : `${cta} (มีคำเตือน)`}
      </Button>
    </div>
  );
}

function SwapSheet({ plan, index, onClose, onPick }: { plan: Plan; index: number | null; onClose: () => void; onPick: (a: Alternative) => void }) {
  const [any, setAny] = useState(false);
  const alts = useMemo(
    () => (index === null ? [] : findAlternatives(plan, index, { sameRole: !any, limit: 6 })),
    [plan, index, any],
  );
  const cur = index !== null ? activityById(plan.items[index]?.activityId ?? "") : null;
  return (
    <Sheet open={index !== null} onClose={onClose} title={`สลับ: ${tx(cur?.name)}`}>
      <div className="mb-3 flex gap-2">
        <Chip active={!any} onClick={() => setAny(false)}>
          ประเภทเดียวกัน
        </Chip>
        <Chip active={any} onClick={() => setAny(true)}>
          ทุกประเภท
        </Chip>
      </div>
      {alts.length === 0 ? (
        <p className="text-sm">ไม่พบตัวเลือกที่ผ่านเงื่อนไขบังคับของคุณ ลอง “ทุกประเภท” หรือแก้เงื่อนไขทริป</p>
      ) : (
        <div className="space-y-2">
          {alts.map((a) => (
            <AltCard key={a.activity.id} alt={a} cta="เลือกอันนี้" onPick={() => onPick(a)} />
          ))}
        </div>
      )}
    </Sheet>
  );
}

function CancelSheet({ plan, index, onClose, onPick }: { plan: Plan; index: number | null; onClose: () => void; onPick: (a: Alternative) => void }) {
  const alts = useMemo(() => (index === null ? [] : findAlternatives(plan, index, { sameRole: true, limit: 3 })), [plan, index]);
  const cur = index !== null ? activityById(plan.items[index]?.activityId ?? "") : null;
  const isCancelled = index !== null && plan.items[index]?.cancelledByOrganizer;
  return (
    <Sheet open={index !== null} onClose={onClose} title="หาแผนทดแทน">
      <div className="space-y-3">
        {isCancelled && <DemoBanner text="สถานการณ์จำลอง: ผู้จัดยกเลิกรอบ" />}
        <div className="rounded-[20px] bg-cream/60 p-3 text-sm">
          <p className="font-semibold">{tx(cur?.name)}</p>
          <p className="mt-1">
            การเปลี่ยนแผนในแอป <b>แยกจาก</b> การยกเลิกการจองกับผู้จัด — เรื่องเปลี่ยนรอบหรือคืนเงินต้องติดต่อผู้จัดตามเงื่อนไขจริง
            ({cur?.changePolicy || cur?.policy ? "ดูนโยบายในหน้ารายละเอียด" : "ยังไม่มีนโยบายที่ตรวจได้ ต้องสอบถามผู้จัด"})
          </p>
          <p className="mt-1 text-ink-soft">ระบบคงเวลาและกิจกรรมอื่นไว้เท่าที่จัดได้ รายการที่ผู้จัดยืนยันแล้วจะไม่ถูกเลื่อน</p>
        </div>
        {alts.length === 0 ? (
          <p className="text-sm">ยังไม่พบกิจกรรมแทนที่ผ่านเงื่อนไข ลองลบรายการนี้ หรือ “จัดแผนใหม่”</p>
        ) : (
          alts.map((a) => <AltCard key={a.activity.id} alt={a} cta="ยืนยันใช้แทน" onPick={() => onPick(a)} />)
        )}
      </div>
    </Sheet>
  );
}

function TimeSheet({ entry, onClose, onPin }: { entry: TimelineEntry | null; onClose: () => void; onPin: (t: number | undefined) => void }) {
  if (!entry) return null;
  const a = entry.activity;
  const s = a.schedule;
  return (
    <Sheet open onClose={onClose} title={`เลื่อนเวลา: ${tx(a.name)}`}>
      <p className="mb-3 text-sm text-ink-soft">
        ถึงประมาณ <span className="num font-bold text-ink">{hhmm(entry.arrive)}</span> ·{" "}
        {scheduleText(s)}
      </p>
      <div className="flex flex-wrap gap-2">
        {s.type === "slots"
          ? s.slots.map((t) => (
              <Chip key={t} active={entry.start === t} onClick={() => onPin(t)}>
                <span className="num">{hhmm(t)}</span>
                {t < entry.arrive ? " (ไปไม่ทัน)" : ""}
              </Chip>
            ))
          : [-30, -15, 15, 30, 60].map((d) => (
              <Chip key={d} onClick={() => onPin(entry.start + d)}>
                <span className="num">
                  {d > 0 ? "+" : "−"}
                  {Math.abs(d)} นาที → {hhmm(entry.start + d)}
                </span>
              </Chip>
            ))}
      </div>
      <Button variant="soft" className="mt-4 w-full" onClick={() => onPin(undefined)}>
        ให้ระบบจัดเวลาอัตโนมัติ
      </Button>
    </Sheet>
  );
}

function AddSheet({ open, plan, onClose, onAdd }: { open: boolean; plan: Plan; onClose: () => void; onAdd: (id: string) => void }) {
  const [q, setQ] = useState("");
  const { favorites } = useStore();
  const list = ACTIVITIES.filter((a) => !plan.items.some((i) => i.activityId === a.id))
    .filter((a) => !q || `${tx(a.name)} ${tx(a.area)}`.includes(q))
    .map((a) => ({ a, reason: hardFilter(a, { ...plan.input, clusterPref: "any", districtPref: "any" }), fav: favorites.includes(a.id) }))
    .sort((x, y) => Number(y.fav) - Number(x.fav) || Number(!!x.reason) - Number(!!y.reason));
  return (
    <Sheet open={open} onClose={onClose} title="เพิ่มกิจกรรมเข้าแผน">
      <div className="relative mb-3">
        <Search size={16} className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-ink-soft" aria-hidden />
        <label htmlFor="addq" className="sr-only">
          ค้นหากิจกรรม
        </label>
        <input id="addq" value={q} onChange={(e) => setQ(e.target.value)} placeholder="ค้นหาชื่อหรือย่าน" className={`${inputCls} rounded-full pl-10`} />
      </div>
      <ul className="space-y-2">
        {list.map(({ a, reason, fav }) => (
          <li key={a.id}>
            <button type="button" onClick={() => onAdd(a.id)} className="flex w-full items-center gap-3 rounded-[20px] bg-cream/50 p-3 text-left hover:bg-cream">
              <CategoryArt cat={primaryCategory(a)} size={36} />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">
                  {fav ? "♥ " : ""}
                  {tx(a.name)}
                </span>
                <span className="block text-xs text-ink-soft">
                  {tx(a.area)} · {priceText(a.price)}
                  {reason ? " · ไม่ผ่านเงื่อนไขบางข้อ (จะแสดงคำเตือน)" : ""}
                </span>
              </span>
              <Plus size={18} aria-hidden />
            </button>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}

function BookingSheet({
  entry,
  people,
  date,
  onClose,
  onViewed,
  onConfirmDemo,
}: {
  entry: TimelineEntry | null;
  people: number;
  date: string;
  onClose: () => void;
  onViewed: () => void;
  onConfirmDemo: () => void;
}) {
  if (!entry) return null;
  const a = entry.activity;
  return (
    <Sheet open onClose={onClose} title="ส่งต่อการจอง">
      <div className="space-y-3 text-sm">
        <ol className="grid grid-cols-3 gap-1.5 text-center text-xs">
          {["กดดูช่องทางจอง", "ผู้จัดยืนยันรอบ", "ชำระกับผู้จัด"].map((s, i) => {
            const done = (i === 0 && entry.item.booking !== "none") || (i === 1 && entry.item.booking === "confirmed_demo");
            return (
              <li key={s} className={`rounded-xl p-2 ${done ? "bg-ok-bg text-ok" : "bg-cream/60"}`}>
                <span className="num font-bold">{i + 1}</span>
                <br />
                {s}
              </li>
            );
          })}
        </ol>
        {a.bookingUrl ? (
          <>
            <p>เปิดเว็บไซต์ทางการของผู้จัด (ตรวจเมื่อ {a.checkedAt ? dateThai(a.checkedAt) : "—"}) การออกจากแอปไม่ได้แปลว่าจองสำเร็จ</p>
            <LinkButton href={a.bookingUrl} target="_blank" rel="noreferrer" className="w-full" onClick={onViewed}>
              เปิดช่องทางทางการ <ExternalLink size={16} aria-hidden />
            </LinkButton>
          </>
        ) : (
          <>
            <DemoBanner text="หน้าจำลองการส่งต่อจอง" />
            <p>ข้อมูลที่จะส่งต่อผู้จัด (เก็บเท่าที่จำเป็นตาม PDPA):</p>
            <ul className="num rounded-2xl bg-cream/50 p-3">
              <li>กิจกรรม: {tx(a.name)}</li>
              <li>วันที่: {dateThai(date)}</li>
              <li>รอบ: {hhmm(entry.start)}</li>
              <li>จำนวนคน: {people}</li>
              <li>ชื่อผู้จอง: (กรอกเมื่อระบบจริงพร้อม)</li>
            </ul>
            <Button variant="soft" className="w-full" onClick={onViewed}>
              บันทึกว่า “ดูช่องทางจองแล้ว”
            </Button>
            {demoTools() && (
              <Button variant="outline" className="w-full" onClick={onConfirmDemo}>
                จำลอง: ผู้จัดยืนยันรอบ (เดโม)
              </Button>
            )}
            <p className="text-xs text-ink-soft">
              ไม่มีการชำระเงินหรือส่งข้อมูลจริง ระบบ Referral ID และการยืนยันกลับจากผู้จัดอยู่ในระยะนำร่อง
            </p>
          </>
        )}
      </div>
    </Sheet>
  );
}

function HelpSheet({
  plan,
  entry,
  onClose,
  onFindAlt,
  onChangeRequest,
}: {
  plan: Plan;
  entry: TimelineEntry | null;
  onClose: () => void;
  onFindAlt: () => void;
  onChangeRequest: (k: ChangeKind) => void;
}) {
  const { addIncident, showToast } = useStore();
  const [kind, setKind] = useState<"not_as_described" | null>(null);
  const [detail, setDetail] = useState("");
  const [err, setErr] = useState("");
  if (!entry) return null;
  const a = entry.activity;
  const submit = () => {
    const r = incidentSchema.safeParse({ planId: plan.id, activityId: a.id, kind, detail, at: new Date().toISOString() });
    if (!r.success) {
      setErr(r.error.issues[0].message);
      return;
    }
    addIncident(r.data);
    setDetail("");
    setKind(null);
    setErr("");
    showToast("บันทึกในเครื่องนี้แล้ว — ยังไม่ได้ส่งถึงผู้จัด");
  };
  return (
    <Sheet open onClose={onClose} title="ติดต่อผู้จัด / ขอความช่วยเหลือ">
      <div className="space-y-4 text-sm">
        <div className="rounded-[20px] bg-cream/60 p-3">
          <p className="font-bold">{tx(a.name)}</p>
          <p className="num">
            {hhmm(entry.start)}–{hhmm(entry.end)} · {plan.input.people} คน
          </p>
          <p>จุดนัดพบ: {tx(a.meetingPoint)}</p>
          <p className="text-ink-soft">{tx(a.address)}</p>
          <p className="mt-1">
            ข้อมูลอ้างอิง: {entry.item.booking === "confirmed_demo" ? "สถานะยืนยันจำลองในเดโม (ไม่ใช่เลขจองจริง)" : "ยังไม่มีการจองที่ยืนยัน"}
          </p>
          <p>ผู้จัด: {tx(a.organizer)} · {tx(a.contact)}</p>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <Button variant="soft" size="sm" onClick={onFindAlt}>
            หาแผนทดแทน
          </Button>
          <Button variant="soft" size="sm" onClick={() => onChangeRequest("cancel")}>
            ขอยกเลิกการจอง
          </Button>
          <Button variant="soft" size="sm" onClick={() => onChangeRequest("reschedule")}>
            ขอเลื่อนรอบ
          </Button>
          <Button variant="soft" size="sm" onClick={() => setKind("not_as_described")}>
            บริการไม่ตรงที่แจ้ง
          </Button>
          <Button variant="soft" size="sm" onClick={() => onChangeRequest("reduce_people")}>
            ผู้ร่วมทริปไม่มา
          </Button>
        </div>

        {kind && (
          <Field label="บันทึกรายละเอียด (เก็บในเครื่องนี้เท่านั้น)" htmlFor="inc" error={err}>
            <textarea id="inc" rows={3} className={`${inputCls} py-3`} value={detail} onChange={(e) => setDetail(e.target.value)} />
            <Button size="sm" className="mt-2" onClick={submit}>
              บันทึกเหตุ
            </Button>
          </Field>
        )}

        <div className="rounded-[20px] border-2 border-danger/30 p-3">
          <p className="font-bold text-danger">เหตุเร่งด่วน / อุบัติเหตุ</p>
          <ul className="num mt-1 space-y-1">
            <li>
              แจ้งเหตุ/ตำรวจ <a className="font-bold underline" href="tel:191">191</a>
            </li>
            <li>
              การแพทย์ฉุกเฉิน <a className="font-bold underline" href="tel:1669">1669</a>
            </li>
            <li>
              ตำรวจท่องเที่ยว <a className="font-bold underline" href="tel:1155">1155</a>
            </li>
          </ul>
          <p className="mt-1 text-xs text-ink-soft">
            แหล่งอ้างอิง: thailand.go.th และหน้าเบอร์ติดต่อหน่วยงานไทยของสถานทูตอิตาลีประจำประเทศไทย (ตรวจ 14 พ.ย. 2569)
            ผู้จัดดูแลเหตุที่หน้างานตามข้อตกลงบริการ แอปแสดงจุดนัดพบเท่านั้น ไม่ได้ส่งตำแหน่งของคุณไปที่ใด
          </p>
        </div>
      </div>
    </Sheet>
  );
}

function FeedbackSheet({ open, planId, onClose }: { open: boolean; planId: string; onClose: () => void }) {
  const { addFeedback, showToast } = useStore();
  const [matched, setMatched] = useState<"yes" | "partly" | "no" | null>(null);
  const [lessTime, setLessTime] = useState<"yes" | "same" | "no" | null>(null);
  const [comment, setComment] = useState("");
  const [err, setErr] = useState("");
  return (
    <Sheet open={open} onClose={onClose} title="ความคิดเห็นหลังทริป">
      <div className="space-y-4 text-sm">
        <fieldset>
          <legend className="mb-2 font-semibold">กิจกรรมตรงกับที่คาดไหม</legend>
          <div className="flex flex-wrap gap-2">
            {(
              [
                ["yes", "ตรง"],
                ["partly", "บางส่วน"],
                ["no", "ไม่ตรง"],
              ] as const
            ).map(([v, l]) => (
              <Chip key={v} active={matched === v} onClick={() => setMatched(v)}>
                {l}
              </Chip>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend className="mb-2 font-semibold">ใช้เวลาวางแผนน้อยลงไหม</legend>
          <div className="flex flex-wrap gap-2">
            {(
              [
                ["yes", "น้อยลง"],
                ["same", "เท่าเดิม"],
                ["no", "มากขึ้น"],
              ] as const
            ).map(([v, l]) => (
              <Chip key={v} active={lessTime === v} onClick={() => setLessTime(v)}>
                {l}
              </Chip>
            ))}
          </div>
        </fieldset>
        <Field label="ความคิดเห็นเพิ่มเติม" htmlFor="fb" error={err}>
          <textarea id="fb" rows={3} className={`${inputCls} py-3`} value={comment} onChange={(e) => setComment(e.target.value)} />
        </Field>
        <p className="text-xs text-ink-soft">ปลายทางข้อมูล: บันทึกในเครื่องนี้สำหรับเดโม ยังไม่ส่งถึงทีมหรือผู้จัด</p>
        <Button
          className="w-full"
          onClick={() => {
            const r = feedbackSchema.safeParse({ planId, matched, lessTime, comment, at: new Date().toISOString() });
            if (!r.success) {
              setErr("กรุณาเลือกคำตอบทั้งสองข้อ");
              return;
            }
            addFeedback(r.data);
            showToast("ขอบคุณ บันทึกความคิดเห็นในเครื่องแล้ว");
            setErr("");
            onClose();
          }}
        >
          ส่งความคิดเห็น
        </Button>
      </div>
    </Sheet>
  );
}

/* ───────── เปลี่ยนแปลงการจองหลังจองแล้ว ───────── */

const CHANGE_KIND_SHORT: Record<ChangeKind, string> = {
  reduce_people: "ขอลดจำนวนคน",
  cancel: "ขอยกเลิก",
  reschedule: "ขอเลื่อนรอบ",
};

function ChangeSheet({
  plan,
  tl,
  state,
  onClose,
  onState,
  onApply,
  onFindAlt,
  onReschedule,
}: {
  plan: Plan;
  tl: Timeline;
  state: { kind: ChangeKind; index: number | null; toPeople: number } | null;
  onClose: () => void;
  onState: (s: { kind: ChangeKind; index: number | null; toPeople: number }) => void;
  onApply: (items: PlanItem[], people?: number) => void;
  onFindAlt: (i: number) => void;
  onReschedule: (i: number) => void;
}) {
  const { showToast, logEvent } = useStore();
  const [note, setNote] = useState("");
  const [copied, setCopied] = useState(false);
  if (!state) return null;
  const { kind, toPeople } = state;
  const people = plan.input.people;
  // ลดจำนวนคน = กระทบทุกกิจกรรมในแผน · ยกเลิก/เลื่อน = กิจกรรมเดียว
  const targets = kind === "reduce_people" ? tl.entries.map((e, i) => ({ e, i })) : state.index !== null ? [{ e: tl.entries[state.index], i: state.index }] : [];
  const title = kind === "reduce_people" ? "ผู้ร่วมทริปไม่มา · ลดจำนวนคน" : kind === "cancel" ? "ขอยกเลิกการจอง" : "ขอเลื่อนรอบ";

  // กิจกรรมที่ต้องแจ้งร้าน: walk-in ไม่ต้องแจ้ง · ลดคนแต่ยังไม่ได้จองก็ไม่ต้องแจ้ง
  const notify = targets.filter(({ e }) => {
    const pol = e.activity.changePolicy;
    return !(pol && !pol.bookingRequired) && (kind !== "reduce_people" || isBooked(e.item));
  });
  const sent = notify.length > 0 && notify.every(({ e }) => e.item.change?.kind === kind && e.item.change.status !== "draft");
  const markSent = () => {
    const ids = new Set(notify.map((t) => t.i));
    const change = { kind, fromPeople: people, toPeople: kind === "reduce_people" ? toPeople : people, requestedAt: new Date().toISOString(), status: "sent" as const, note: note || undefined };
    onApply(plan.items.map((it, i) => (ids.has(i) ? { ...it, change } : it)));
    logEvent({ type: "help_opened", planId: plan.id, demo: plan.isDemo });
    showToast("บันทึกว่าแจ้งร้านแล้ว · รอร้านตอบ");
  };
  const applyPeople = () => {
    onApply(plan.items, toPeople);
    showToast(`ปรับแผนเป็น ${toPeople} คนแล้ว`);
    onClose();
  };

  return (
    <Sheet open onClose={onClose} title={title}>
      <div className="space-y-4 text-sm">
        <div className="rounded-[20px] bg-cream/60 p-3">
          <p>
            ร้านเป็นผู้ตัดสินเรื่องเงินคืนหรือค่าใช้จ่ายตามนโยบายที่แจ้งไว้ แอป<b>ไม่หักหรือคืนเงินเอง</b> — ตัวเลขด้านล่างเป็นค่าประมาณจากนโยบายเพื่อช่วยตัดสินใจ
          </p>
        </div>

        {kind === "reduce_people" && (
          <div className="flex flex-wrap items-center gap-3">
            <span className="font-semibold">จำนวนคนใหม่</span>
            <Stepper label="จำนวนคนใหม่" value={toPeople} min={1} max={Math.max(1, people - 1)} onChange={(v) => onState({ ...state, toPeople: v })} />
            <span className="num text-ink-soft">จากเดิม {people} คน</span>
          </div>
        )}

        <ul className="space-y-3">
          {targets.map(({ e, i }) => {
            const im = assessChange(plan, e, kind, toPeople);
            const pol = im.policy;
            const walkIn = pol && !pol.bookingRequired;
            const booked = isBooked(e.item);
            const msg = changeMessage(plan, e, kind, toPeople, note);
            const st = e.item.change;
            return (
              <li key={i} className="rounded-[20px] bg-surface p-3 ring-1 ring-line">
                <div className="flex items-start gap-2">
                  <span className="num font-bold">{hhmm(e.start)}</span>
                  <span className="flex-1 font-semibold">{tx(e.activity.name)}</span>
                  {pol?.demo && <Badge tone="outline">นโยบายจำลอง</Badge>}
                </div>
                {walkIn ? (
                  <p className="mt-1 text-ink-soft">ไม่ต้องจองล่วงหน้า ปรับในแผนได้เลย ไม่ต้องแจ้งร้าน</p>
                ) : (
                  <>
                    <dl className="num mt-2 grid grid-cols-2 gap-1.5 text-xs sm:grid-cols-4">
                      <div className="rounded-xl bg-cream/50 p-2">
                        <dt className="text-ink-soft">เวลาก่อนเริ่ม</dt>
                        <dd className="font-bold">{im.hoursLeft < 0 ? "เริ่มไปแล้ว" : `${Math.floor(im.hoursLeft)} ชม.`}</dd>
                      </div>
                      <div className="rounded-xl bg-cream/50 p-2">
                        <dt className="text-ink-soft">เวลาตัดของร้าน</dt>
                        <dd className="font-bold">{pol ? `${pol.cutoffHours} ชม. · ${im.beforeCutoff ? "ยังทัน" : "เลยแล้ว"}` : "ไม่ทราบ"}</dd>
                      </div>
                      <div className="rounded-xl bg-cream/50 p-2">
                        <dt className="text-ink-soft">{kind === "reschedule" ? "ยอดเดิม" : "ยอดส่วนที่ลด"}</dt>
                        <dd className="font-bold">{kind === "reschedule" ? rangeText(im.costBefore) : rangeText(im.affected)}</dd>
                      </div>
                      <div className="rounded-xl bg-cream/50 p-2">
                        <dt className="text-ink-soft">คาดว่าได้คืน</dt>
                        <dd className="font-bold">
                          {kind === "reschedule" ? "ไม่เกี่ยว" : im.refundEstimate ? `${rangeText(im.refundEstimate)} (${im.refundPct}%)` : "ต้องถามร้าน"}
                        </dd>
                      </div>
                    </dl>
                    {im.notes.length > 0 && (
                      <ul className="mt-2 list-disc space-y-0.5 pl-5 text-xs">
                        {im.notes.map((n) => (
                          <li key={n} className={n.includes("ต่ำกว่าขั้นต่ำ") ? "font-semibold text-danger" : ""}>
                            {n}
                          </li>
                        ))}
                      </ul>
                    )}
                    {kind === "reduce_people" && !booked ? (
                      <p className="mt-2 text-xs text-ink-soft">ยังไม่ได้จองกิจกรรมนี้ ปรับในแผนได้เลย</p>
                    ) : (
                      <div className="mt-2 flex flex-wrap gap-2">
                        <Button
                          size="sm"
                          variant="soft"
                          onClick={async () => {
                            const ok = await copyText(msg);
                            setCopied(true); // คัดลอกไม่ได้ก็ต้องปลดล็อก ไม่งั้นติดตาย ผู้ใช้เลือกข้อความเองจาก "ดูตัวอย่างข้อความ"
                            showToast(ok ? "คัดลอกแล้ว ส่งให้ร้านทางช่องทางของร้าน" : "คัดลอกไม่สำเร็จ ลองเลือกข้อความเอง");
                          }}
                        >
                          <Copy size={14} aria-hidden /> คัดลอกข้อความแจ้งร้าน
                        </Button>
                        {demoTools() && st && st.status === "sent" && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              onApply(plan.items.map((it, j) => (j === i && it.change ? { ...it, change: { ...it.change, status: "confirmed_demo" } } : it)));
                              showToast("บันทึกว่า “ร้านยืนยันการเปลี่ยน (จำลอง)”");
                            }}
                          >
                            จำลอง: ร้านยืนยันการเปลี่ยน
                          </Button>
                        )}
                      </div>
                    )}
                    {st && <p className="mt-1 text-xs font-semibold">สถานะ: {CHANGE_KIND_SHORT[st.kind]} · {CHANGE_STATUS_LABEL[st.status]}</p>}
                  </>
                )}
              </li>
            );
          })}
        </ul>

        <Field label="หมายเหตุถึงร้าน (ไม่บังคับ)" htmlFor="chg-note">
          <input id="chg-note" className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} placeholder="เช่น เพื่อนป่วยกะทันหัน" />
        </Field>

        <details className="rounded-2xl bg-cream/40 p-3 text-xs">
          <summary className="min-h-9 cursor-pointer font-semibold">ดูตัวอย่างข้อความ</summary>
          <pre className="mt-2 whitespace-pre-wrap font-sans">{targets[0] ? changeMessage(plan, targets[0].e, kind, toPeople, note) : ""}</pre>
        </details>

        {notify.length > 0 && (
          <div className="space-y-1">
            <Button className="w-full" variant={kind === "reduce_people" ? "soft" : "primary"} disabled={!copied || sent} onClick={markSent}>
              {sent ? "บันทึกแล้วว่าส่งข้อความให้ร้าน" : "ฉันส่งข้อความให้ร้านแล้ว"}
            </Button>
            {!copied && !sent && <p className="text-xs text-ink-soft">คัดลอกข้อความแจ้งร้านด้านบน แล้วส่งเองก่อน ปุ่มนี้จึงจะกดได้</p>}
          </div>
        )}
        {kind === "reduce_people" && (
          <Button className="w-full" onClick={applyPeople}>
            ปรับแผนเป็น {toPeople} คน
          </Button>
        )}
        {kind === "cancel" && state.index !== null && (
          <div className="grid grid-cols-2 gap-2">
            <Button
              variant="danger"
              onClick={() => {
                onApply(plan.items.filter((_, j) => j !== state.index));
                showToast("ลบจากแผนแล้ว — การจองกับร้านยังต้องยกเลิกตามที่แจ้ง");
                onClose();
              }}
            >
              ลบออกจากแผน
            </Button>
            <Button variant="soft" onClick={() => onFindAlt(state.index!)}>
              หากิจกรรมแทน
            </Button>
          </div>
        )}
        {kind === "reschedule" && state.index !== null && (
          <Button variant="soft" className="w-full" onClick={() => onReschedule(state.index!)}>
            เลือกรอบใหม่ในแผน (รอร้านยืนยัน)
          </Button>
        )}
        <p className="text-xs text-ink-soft">
          แอปไม่ได้ส่งข้อความให้ร้าน ต้องส่งเองผ่านช่องทางของร้าน
        </p>
      </div>
    </Sheet>
  );
}

/* ───────── ต้นแบบวางแผนกลุ่ม (ระยะต่อยอด) ───────── */

function GroupPrototype({ tl }: { tl: Timeline }) {
  const [open, setOpen] = useState(false);
  const perPerson = tl.budget.perPersonMax;
  const members = [
    { name: "เจ้าของแผน", rule: "ยืนยันฉบับล่าสุด", conflict: null as string | null },
    {
      name: "เพื่อน A (จำลอง)",
      rule: "ในร่มเท่านั้น",
      conflict: tl.entries.some((e) => e.activity.indoor !== "indoor") ? "มีกิจกรรมกลางแจ้งในแผน" : null,
    },
    {
      name: "เพื่อน B (จำลอง)",
      rule: "งบไม่เกิน ฿800/คน",
      conflict: perPerson > 800 ? `แผนนี้ ${baht(perPerson)}/คน เกินไป ${baht(perPerson - 800)}` : null,
    },
  ];
  return (
    <section className="no-print rounded-[24px] bg-cream/50 p-4">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-h-11 w-full items-center gap-2 text-left">
        <Users size={18} aria-hidden />
        <span className="flex-1 font-bold">วางแผนกับเพื่อน / คู่รัก</span>
        <Badge tone="outline">ต้นแบบ · ระยะต่อยอด</Badge>
      </button>
      {open && (
        <div className="mt-3 space-y-2 text-sm">
          <p className="text-ink-soft">ข้อมูลกลุ่มจำลอง ยังใช้งานจริงไม่ได้ — แสดงแนวคิด: ผู้ร่วมระบุข้อจำกัด เสนอ/โหวต และเจ้าของยืนยัน</p>
          {members.map((m) => (
            <div key={m.name} className="rounded-2xl bg-surface p-3 ring-1 ring-line">
              <p className="font-semibold">{m.name}</p>
              <p className="text-xs text-ink-soft">ข้อจำกัด: {m.rule}</p>
              {m.conflict && <p className="mt-1 text-xs font-semibold text-danger">ขัดกัน: {m.conflict} — คงข้อจำกัดไว้จนผู้เกี่ยวข้องแก้เอง</p>}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

/* ───────── หน้าแผนของฉัน ───────── */

export function PlansScreen() {
  const { plans, deletePlan, ready, showToast } = useStore();
  const [del, setDel] = useState<Plan | null>(null);
  const saved = plans.filter((p) => p.savedAt);
  return (
    <div className="space-y-4">
      <ScreenHeader title="แผนของฉัน" subtitle="บันทึกในเบราว์เซอร์นี้" />
      {ready && saved.length === 0 ? (
        <div className="rounded-[24px] bg-surface p-6 text-center ring-1 ring-line">
          <p className="font-bold">ยังไม่มีแผนที่บันทึก</p>
          <p className="mt-1 text-sm text-ink-soft">เริ่มวางแผน หรือเปิดแผนตัวอย่างเพื่อดูการทำงาน</p>
          <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:justify-center">
            <Button onClick={() => go("plan-new")}>เริ่มวางแผน</Button>
            <Button variant="soft" onClick={() => go("plan-demo")}>
              ลองแผนตัวอย่าง
            </Button>
          </div>
        </div>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {saved.map((p) => {
            const tl = computeTimeline(p);
            const errs = tl.warnings.filter((w) => w.level === "error").length;
            return (
              <li key={p.id} className="rounded-[24px] bg-surface p-4 ring-1 ring-line">
                <a href={`#plan-${p.id}`} className="block rounded-lg">
                  <div className="flex items-center gap-2">
                    <p className="flex-1 font-bold">{p.title}</p>
                    {p.isDemo && <Badge tone="yellow">เดโม</Badge>}
                  </div>
                  <p className="text-sm text-ink-soft">{dateThai(p.input.date)}</p>
                  <p className="num mt-1 text-sm">
                    {tl.entries.length} กิจกรรม · {hhmm(p.input.start)}–{hhmm(tl.finish)} · {bahtRange(tl.budget.perPersonMin, tl.budget.perPersonMax)}/คน
                  </p>
                  {errs > 0 && <p className="mt-1 text-xs font-semibold text-danger">มี {errs} คำเตือนที่ต้องแก้</p>}
                </a>
                <div className="mt-3 flex gap-2">
                  <Button size="sm" className="flex-1" onClick={() => go(`plan-${p.id}`)}>
                    เปิดแผน
                  </Button>
                  <Button size="sm" variant="ghost" aria-label={`ลบแผน ${p.title}`} onClick={() => setDel(p)}>
                    <Trash2 size={16} aria-hidden />
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <Sheet open={!!del} onClose={() => setDel(null)} title="ลบแผนนี้?">
        <p className="text-sm">“{del?.title}” จะถูกลบจากเบราว์เซอร์นี้</p>
        <div className="mt-4 flex gap-2">
          <Button variant="soft" className="flex-1" onClick={() => setDel(null)}>
            ยกเลิก
          </Button>
          <Button
            variant="danger"
            className="flex-1"
            onClick={() => {
              if (del) deletePlan(del.id);
              setDel(null);
              showToast("ลบแผนแล้ว");
            }}
          >
            ลบ
          </Button>
        </div>
      </Sheet>
    </div>
  );
}

export function PlanScreen({ id }: { id: string }) {
  const { plans, upsertPlan, ready } = useStore();
  const plan = plans.find((p) => p.id === id);
  if (!ready) return <p className="pt-10 text-center text-sm text-ink-soft">กำลังโหลดแผน…</p>;
  if (!plan)
    return (
      <div className="pt-10 text-center">
        <p className="font-bold">ไม่พบแผนนี้ในเบราว์เซอร์นี้</p>
        <p className="mt-1 text-sm text-ink-soft">แผนเดโมเก็บใน localStorage ของแต่ละเครื่อง</p>
        <Button className="mt-4" onClick={() => go("plans")}>
          ไปที่แผนของฉัน
        </Button>
      </div>
    );
  return (
    <div className="space-y-4">
      <ScreenHeader title="แผนของฉัน" subtitle={dateThai(plan.input.date)} onBack={() => go("plans")} />
      <PlanEditor plan={plan} saved onChange={(p) => upsertPlan({ ...p, savedAt: new Date().toISOString() })} />
    </div>
  );
}

function RideSheet({ ride, onClose, onHandoff }: { ride: RideSuggestion | null; onClose: () => void; onHandoff: (provider: string) => void }) {
  const { showToast } = useStore();
  if (!ride) return null;
  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      showToast("คัดลอกที่อยู่แล้ว · วางในช่องปลายทางของแอปเรียกรถ");
    } catch {
      showToast("คัดลอกไม่ได้ในเบราว์เซอร์นี้ · กดค้างที่ข้อความเพื่อคัดลอกเอง");
    }
  };
  return (
    <Sheet open onClose={onClose} title="เรียกรถช่วงนี้">
      <div className="space-y-4 text-sm">
        <div className="rounded-2xl bg-cream/50 p-3">
          <p>
            <span className="text-ink-soft">จาก</span> <span className="font-semibold">{ride.from.name}</span>
          </p>
          <p>
            <span className="text-ink-soft">ไป</span> <span className="font-semibold">{ride.to.name}</span>
          </p>
        </div>
        <dl className="grid grid-cols-2 gap-2">
          <div className="rounded-2xl bg-surface p-3 ring-1 ring-cream">
            <dt className="text-xs text-ink-soft">ควรกดเรียกประมาณ</dt>
            <dd className="num text-lg font-bold">{hhmm(ride.callAt)}</dd>
            <dd className="text-xs text-ink-soft">ออกเดินทาง {hhmm(ride.departAt)}</dd>
          </div>
          <div className="rounded-2xl bg-surface p-3 ring-1 ring-cream">
            <dt className="text-xs text-ink-soft">ค่ารถ (ค่าประมาณ)</dt>
            <dd className="num text-lg font-bold">
              {baht(ride.fareMin)}–{baht(ride.fareMax)}
            </dd>
            <dd className="text-xs text-ink-soft">
              ทั้งกลุ่ม · {ride.cars} คัน · ~{ride.rideMinutes} นาที
            </dd>
          </div>
        </dl>
        <p className="text-xs text-ink-soft">ราคาจริงขึ้นกับแอป ช่วงเวลา และสภาพจราจร — ดูราคาสุดท้ายในแอปก่อนกดยืนยันทุกครั้ง</p>

        {ride.usable ? (
          <>
            <div>
              <p className="mb-1 text-xs font-semibold">ที่อยู่ปลายทางสำหรับวางในแอป</p>
              <div className="flex items-start gap-2 rounded-2xl bg-surface p-3 ring-1 ring-cream">
                <span className="flex-1 select-all">{ride.to.address}</span>
                <button type="button" onClick={() => copy(ride.to.address!)} aria-label="คัดลอกที่อยู่ปลายทาง" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-cream">
                  <Copy size={16} aria-hidden />
                </button>
              </div>
            </div>
            <div>
              <p className="mb-2 text-xs font-semibold">เปิดแอปเรียกรถ (แอปที่จดทะเบียนกับกรมการขนส่งทางบก)</p>
              <div className="grid grid-cols-3 gap-2">
                {RIDE_PROVIDERS.map((p) => (
                  <a
                    key={p.id}
                    href={p.url}
                    target="_blank"
                    rel="noreferrer"
                    onClick={() => onHandoff(p.id)}
                    className="inline-flex min-h-11 items-center justify-center gap-1 rounded-full bg-orange px-2 text-xs font-semibold text-ink"
                  >
                    {p.name} <ExternalLink size={12} aria-hidden />
                  </a>
                ))}
              </div>
              <a href={GRAB_FARE_CHECK} target="_blank" rel="noreferrer" className="mt-2 inline-flex min-h-11 items-center gap-1 text-xs font-semibold text-olive underline">
                เช็กค่าโดยสารคร่าว ๆ (Grab Fare Check) <ExternalLink size={12} aria-hidden />
              </a>
            </div>
          </>
        ) : (
          <div role="note" className="rounded-2xl border border-dashed border-gold p-3">
            <p className="font-semibold">ที่อยู่จำลอง · เรียกรถจริงไม่ได้</p>
            <p className="mt-1 text-xs text-ink-soft">
              {ride.from.real ? "" : `“${ride.from.name}” `}
              {!ride.from.real && !ride.to.real ? "และ " : ""}
              {ride.to.real ? "" : `“${ride.to.name}” `}
              เป็นสถานที่ในข้อมูลเดโม ไม่มีที่อยู่จริงให้ส่งต่อ — ปุ่มแอปเรียกรถจะใช้ได้กับกิจกรรมที่มีที่อยู่จริงเท่านั้น
            </p>
            <div className="mt-2 grid grid-cols-3 gap-2" aria-hidden>
              {RIDE_PROVIDERS.map((p) => (
                <span key={p.id} className="inline-flex min-h-11 items-center justify-center rounded-full bg-cream px-2 text-xs font-semibold text-ink-soft opacity-60">
                  {p.name}
                </span>
              ))}
            </div>
          </div>
        )}
        <p className="text-[11px] text-ink-soft">
          ONE DAY THAI LIFE ไม่ได้เรียกรถ ไม่รับชำระเงิน และไม่ใช่พันธมิตรของแอปเหล่านี้ — เป็นการพาไปเปิดแอปพร้อมข้อมูลที่ต้องใช้เท่านั้น
        </p>
      </div>
    </Sheet>
  );
}

function LineInfo({ lines, date }: { lines: LineLookup; date?: string }) {
  if (lines.kind === "no_data") return null;
  return (
    <div className="w-full basis-full text-xs" data-testid="line-info">
      {lines.kind === "lines" && (
        <>
          <ul className="space-y-1">
            {lines.options.slice(0, 2).map((o) => (
              <li key={o.line + o.board} className="flex items-start gap-1.5">
                {o.mode === "rail" ? <TrainFront size={14} className="mt-0.5 shrink-0 text-olive" aria-hidden /> : o.mode === "boat" ? <Ship size={14} className="mt-0.5 shrink-0 text-olive" aria-hidden /> : <Bus size={14} className="mt-0.5 shrink-0 text-olive" aria-hidden />}
                <span>
                  <span className="font-semibold">{lineText(o)}</span>
                  {o.headsign && <span className="text-ink-soft"> · มุ่งหน้า {o.headsign}</span>}
                  {o.walkToBoardMin + o.walkFromAlightMin > 0 && <span className="text-ink-soft"> · เดินไป-กลับป้ายรวม ~{o.walkToBoardMin + o.walkFromAlightMin} นาที</span>}
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-1 text-[11px] text-ink-soft">
            {feedLabel()}
            {date && feedExpired(date) ? " · ⚠️ ข้อมูลอาจเก่ากว่าวันเดินทาง" : ""} · สายอาจเปลี่ยน ตรวจที่ป้ายก่อนขึ้น
          </p>
        </>
      )}
      {lines.kind === "no_direct" && <p className="text-ink-soft">ไม่มีสายเดียวถึงในข้อมูล GTFS — อาจต้องต่อรถ ดู “เปิดเส้นทาง”</p>}
      {lines.kind === "no_coords" && <p className="text-ink-soft">ยังไม่มีข้อมูลสาย (สถานที่จำลอง ไม่มีพิกัดจริง)</p>}
    </div>
  );
}
