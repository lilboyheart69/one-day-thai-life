"use client";

import { CalendarDays, Check, ChevronRight, Sparkles, Wand2, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { activityById } from "@/data/activities";
import { CLUSTERS, NODES } from "@/data/places";
import { blankInput, DECK_MUSTS, deckDemoInput } from "@/lib/demo";
import { activityWindow, generatePlan, generatePlanOptions, type PlanOption, type PlanOptionId } from "@/lib/engine";
import { addDays, baht, earliestStartToday, bahtRange, CATEGORY_META, dateThai, dayNum, dayShort, hhmm, todayBangkok, tx, uid } from "@/lib/format";
import { parseNeeds, type ChipId, type Suggestion } from "@/lib/nlp";
import { shortName } from "@/lib/shortName";
import { tripInputSchema, tripSettingsSchema } from "@/lib/schemas";
import { KEYS, load, save } from "@/lib/storage";
import type { CategoryId, Plan, TripInput } from "@/lib/types";
import { PlanEditor } from "./plan";
import { session } from "./session";
import { go, useStore } from "./store";
import { Badge, Button, Chip, DemoBanner, Field, inputCls, ScreenHeader, Sheet, Stepper } from "./ui";

const TIMES = Array.from({ length: 35 }, (_, i) => 6 * 60 + i * 30); // 06:00–23:00 (รองรับทริปกลางคืน)

/** ใช้ข้อเสนอจากข้อความ — จำนวนคนและงบจะไปกรอกในขั้นที่ 2 ให้ */
function applySuggestion(input: TripInput, s: Suggestion, on: boolean): TripInput {
  if (s.chip === "people") {
    if (!on || !s.value) return input;
    const per = Math.round(input.budget / Math.max(1, input.people));
    return { ...input, people: s.value, budget: input.budgetMode === "perPerson" ? per * s.value : input.budget };
  }
  if (s.chip === "budget") {
    if (!on || !s.value) return input;
    return s.perPerson
      ? { ...input, budgetMode: "perPerson", budget: s.value * input.people }
      : { ...input, budgetMode: "total", budget: s.value };
  }
  return applyChip(input, s.chip, on);
}

function applyChip(input: TripInput, chip: ChipId, on: boolean): TripInput {
  if (chip.startsWith("interest:")) {
    const c = chip.slice(9) as CategoryId;
    const set = new Set(input.interests);
    if (on) set.add(c);
    else set.delete(c);
    return { ...input, interests: [...set] };
  }
  if (chip === "budgetSaver" || chip === "people" || chip === "budget" || chip.startsWith("act:")) return input;
  return { ...input, [chip]: on };
}

export function Wizard({ demo, step }: { demo: boolean; step: number }) {
  const { upsertPlan, logEvent, showToast } = useStore();
  const goStep = (n: number) => go(`plan-${demo ? "demo" : "new"}${n > 1 ? `/${n}` : ""}`);
  const [input, setInput] = useState<TripInput>(() => (demo ? deckDemoInput() : blankInput()));
  /** กิจกรรมที่ต้องมีในแผน (จากหน้ารายละเอียด หรือจากคำที่ผู้ใช้พิมพ์แล้วยืนยัน) */
  const [musts, setMusts] = useState<string[]>(() => (demo ? DECK_MUSTS : []));
  const [draft, setDraft] = useState<Plan | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});

  // โหลดร่างที่ค้างไว้ (เฉพาะโหมดปกติ) หรือกิจกรรมตั้งต้นจากหน้ารายละเอียด
  const initDone = useRef(false);
  useEffect(() => {
    if (initDone.current) return; // StrictMode รัน effect ซ้ำ: รอบสองจะไปโหลดร่างทับค่าตั้งต้นที่เพิ่งใส่ (seed ถูกใช้ไปแล้วในรอบแรก)
    initDone.current = true;
    if (session.seedActivityId) {
      const a = activityById(session.seedActivityId);
      setMusts([session.seedActivityId]);
      session.seedActivityId = null;
      if (a) {
        const hub = CLUSTERS.find((c) => c.id === a.cluster)!.hub;
        const w = activityWindow(a); // ตั้งเวลาทริปให้ตรงเวลากิจกรรม (เช่น ปั่นกลางคืน) ไม่ใช้ 10:00–17:00 ที่ทำให้ไม่มีแผน
        setInput({
          ...blankInput(),
          ...(w && { start: w.start, end: w.end }),
          interests: a.categories.filter((c) => c !== "cafe"),
          requireCafe: a.categories.includes("cafe"),
          clusterPref: a.cluster,
          districtPref: "any",
          startPoint: hub,
          endPoint: hub,
        });
      }
      return;
    }
    if (!demo) {
      const d = load(KEYS.draft, tripInputSchema, null as unknown as TripInput);
      if (d && d.date >= todayBangkok())
        setInput({ ...d, districtPref: "any" });
    }
  }, [demo]);

  useEffect(() => {
    if (!demo) save(KEYS.draft, input);
  }, [input, demo]);

  const update = (patch: Partial<TripInput>) => setInput((i) => ({ ...i, ...patch }));

  const planned = useMemo(() => {
    if (step !== 3) return null;
    return generatePlanOptions(input, musts.length ? { mustInclude: musts.map((id) => ({ activityId: id, booking: "none" as const })) } : {});
  }, [step, input, musts]);
  const result = planned?.base ?? null;
  const options = useMemo(() => planned?.options ?? [], [planned]);
  const [optionId, setOptionId] = useState<PlanOptionId>("recommended");
  // รีเซ็ตเฉพาะเมื่อเงื่อนไขเปลี่ยน — ไม่รีเซ็ตเมื่อแค่ย้อนไปขั้น 2 แล้วกลับมา
  useEffect(() => setOptionId("recommended"), [input, musts]);

  // เก็บแผนที่ผู้ใช้แก้แล้วไว้ ถ้าย้อนกลับไปขั้น 2 แล้วกลับมาโดยเงื่อนไขเดิม จะไม่ถูกจัดใหม่ทับ
  const kept = useRef<{ key: string; plan: Plan } | null>(null);
  const planKey = JSON.stringify([input, musts, optionId]);

  useEffect(() => {
    const opt = options.find((o) => o.id === optionId) ?? options[0];
    if (step === 3 && opt) {
      setDraft(
        kept.current?.key === planKey
          ? kept.current.plan
          : {
              id: uid(),
              title: demo ? "แผนตัวอย่าง: เที่ยว ชิม ช้อป สัมผัสวิถีไทยในหนึ่งวัน" : `ทริปหนึ่งวัน ${dateThai(input.date)}`,
              input,
              items: opt.items,
              isDemo: demo,
              savedAt: null,
              createdAt: new Date().toISOString(),
            },
      );
    } else setDraft(null);
  }, [step, options, optionId, demo, input, planKey]);

  const next = () => {
    if (step === 1) {
      goStep(2);
      return;
    }
    if (step === 2) {
      const r = tripSettingsSchema.safeParse(input);
      const e: Record<string, string> = {};
      if (!r.success) r.error.issues.forEach((iss) => (e[String(iss.path[0])] = iss.message));
      if (input.date === todayBangkok() && input.start < earliestStartToday())
        e.start = `เวลานี้ผ่านไปแล้ว วันนี้เริ่มได้ตั้งแต่ ${hhmm(earliestStartToday())}`;
      if (Object.keys(e).length) {
        setErrors(e);
        document.getElementById(e.start ? "start" : "end")?.focus();
        return;
      }
      setErrors({});
      logEvent({ type: "plan_created", demo });
      goStep(3);
    }
  };

  return (
    <div className="space-y-4">
      <ScreenHeader
        title={step === 1 ? "อยากเที่ยวแบบไหน" : step === 2 ? "ตั้งค่าทริป" : "ตรวจและปรับแผน"}
        subtitle={`ขั้นที่ ${step} จาก 3`}
        onBack={() => (step > 1 ? goStep(step - 1) : history.back())}
      />
      <ol className="flex gap-2" aria-label="ความคืบหน้า">
        {[1, 2, 3].map((s) => (
          <li key={s} className={`h-2 flex-1 rounded-full ${s <= step ? "bg-orange" : "bg-cream"}`} aria-current={s === step ? "step" : undefined}>
            <span className="sr-only">ขั้นที่ {s}</span>
          </li>
        ))}
      </ol>
      {demo && <DemoBanner text="แผนตัวอย่างจากสถานที่จริง · 2 คน งบคนละ ฿2,500 · ราคามื้ออาหารประมาณจากเมนูร้าน" />}
      {musts.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {musts.map((id) => (
            <span key={id} className="inline-flex items-center gap-1">
              <Badge tone="yellow">
                <Check size={14} aria-hidden /> ต้องมี: {tx(activityById(id)?.name)}
              </Badge>
              <button
                type="button"
                onClick={() => setMusts((m) => m.filter((x) => x !== id))}
                aria-label={`เอา ${tx(activityById(id)?.name)} ออกจากรายการที่ต้องมี`}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-cream"
              >
                <X size={14} aria-hidden />
              </button>
            </span>
          ))}
        </div>
      )}

      {step === 1 && <StepNeeds input={input} update={update} setInput={setInput} demo={demo} setMusts={setMusts} />}
      {step === 2 && <StepSettings input={input} update={update} errors={errors} />}
      {step === 3 && result && (
        <>
          {options.length > 1 && <PlanOptionsPicker options={options} value={optionId} onChange={(id) => {
                if (id !== optionId) showToast("เปลี่ยนแผนแล้ว · แก้ต่อได้ก่อนกดบันทึก");
                setOptionId(id);
              }} />}
          {draft && draft.items.length < input.pace && (
            <div role="status" className="rounded-[20px] bg-warn-bg p-3 text-sm">
              <p className="font-semibold">
                จัดได้ {draft.items.length} จาก {input.pace} กิจกรรมที่ตั้งไว้
              </p>
              <p className="mt-1">
                เงื่อนไขที่ติด: {result.diagnosis.blockers.join(" · ") || "งบหรือเวลาไม่พอสำหรับกิจกรรมเพิ่ม"} — ย้อนกลับไปเพิ่มงบหรือขยายเวลาได้
              </p>
            </div>
          )}
          {draft ? (
            <PlanEditor
              plan={draft}
              onChange={(p) => {
                kept.current = { key: planKey, plan: p };
                setDraft(p);
              }}
              onSave={(p) => {
                const saved = { ...p, savedAt: new Date().toISOString() };
                upsertPlan(saved);
                logEvent({ type: "plan_saved", planId: saved.id, demo: saved.isDemo });
                showToast("บันทึกแผนแล้ว");
                go(`plan-${saved.id}`);
              }}
            />
          ) : (
            // options ว่าง = จัดไม่ได้จริง; ถ้ามีตัวเลือกแต่ draft ยังไม่ตั้ง (เฟรมแรก) ไม่แสดงข้อความล้มเหลว
            options.length === 0 && <NoPlan input={input} result={result} onApply={(patch) => setInput((i) => ({ ...i, ...patch }))} />
          )}
        </>
      )}

      {step < 3 && (
        <div className="sticky-cta no-print sticky z-20 flex gap-2 rounded-full bg-canvas/90 p-1 backdrop-blur">
          {step > 1 && (
            <Button variant="soft" onClick={() => goStep(step - 1)}>
              ย้อนกลับ
            </Button>
          )}
          <Button className="flex-1" size="lg" onClick={next}>
            {step === 1 ? "ถัดไป: ตั้งค่าทริป" : "จัดแผนให้ฉัน"}
            <ChevronRight size={18} aria-hidden />
          </Button>
        </div>
      )}
    </div>
  );
}

/* ───────── ขั้นที่ 1 ───────── */

function StepNeeds({
  input,
  update,
  setInput,
  demo,
  setMusts,
}: {
  input: TripInput;
  update: (p: Partial<TripInput>) => void;
  setInput: React.Dispatch<React.SetStateAction<TripInput>>;
  demo: boolean;
  setMusts: React.Dispatch<React.SetStateAction<string[]>>;
}) {
  const [parsed, setParsed] = useState<ReturnType<typeof parseNeeds> | null>(null);
  const [decided, setDecided] = useState<Record<string, "yes" | "no">>({});

  // เคสเดโม: แสดงชิปที่ระบบเสนอจากข้อความทันที ให้ผู้ใช้กดยืนยันเอง
  useEffect(() => {
    if (demo && input.note) {
      setParsed(parseNeeds(input.note));
      setInput((i) => ({ ...i, indoorOnly: false, requireCafe: false, photo: false }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [demo]);

  const analyze = () => {
    setParsed(parseNeeds(input.note));
    setDecided({});
  };
  const decide = (s: Suggestion, v: "yes" | "no") => {
    setDecided((d) => ({ ...d, [s.chip]: v }));
    if (s.chip.startsWith("act:")) {
      const id = s.chip.slice(4);
      setMusts((m) => (v === "yes" ? (m.includes(id) ? m : [...m, id]) : m.filter((x) => x !== id)));
      return;
    }
    setInput((i) => applySuggestion(i, s, v === "yes"));
  };
  const pending = parsed?.suggestions.filter((s) => !decided[s.chip]) ?? [];

  return (
    <div className="space-y-5">
      <section className="space-y-2">
        <h2 className="text-base font-bold">ความสนใจ (เลือกได้หลายหมวด)</h2>
        <div className="flex flex-wrap gap-2">
          {(["food", "craft", "art", "culture", "community", "history"] as CategoryId[]).map((c) => (
            <Chip
              key={c}
              active={input.interests.includes(c)}
              onClick={() => update({ interests: input.interests.includes(c) ? input.interests.filter((x) => x !== c) : [...input.interests, c] })}
            >
              {CATEGORY_META[c].label}
            </Chip>
          ))}
        </div>
      </section>

      <section className="space-y-2 rounded-[24px] bg-surface p-4 ring-1 ring-line">
        <label htmlFor="note" className="text-base font-bold">
          บอกความต้องการเพิ่มเติม
        </label>
        <textarea
          id="note"
          rows={3}
          value={input.note}
          onChange={(e) => update({ note: e.target.value })}
          placeholder="เช่น ไม่ชอบอากาศร้อน อยากทำกิจกรรมในอาคาร และแวะคาเฟ่ถ่ายรูป"
          className={`${inputCls} py-3 leading-relaxed`}
        />
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs text-ink-soft">ระบบใช้กฎจับคำภาษาไทย (ยังไม่ใช่ AI) แล้วเสนอชิปให้คุณยืนยันเอง</p>
          <Button size="sm" variant="soft" onClick={analyze} disabled={!input.note.trim()}>
            <Wand2 size={15} aria-hidden /> ตีความข้อความ
          </Button>
        </div>

        {parsed && (
          <div className="space-y-3 border-t border-line pt-3" aria-live="polite">
            {parsed.suggestions.length > 0 && (
              <div className="space-y-2">
                <p className="text-sm font-semibold">ระบบเสนอเงื่อนไข — กดยืนยันหรือไม่ใช้</p>
                {parsed.suggestions.map((s) => (
                  <div key={s.chip} className="flex flex-wrap items-center gap-2 rounded-2xl bg-canvas p-2">
                    <Badge tone={decided[s.chip] === "yes" ? "orange" : decided[s.chip] === "no" ? "outline" : "cream"}>{s.label}</Badge>
                    <span className="min-w-0 flex-1 truncate text-xs text-ink-soft">
                      จาก “<span data-no-translate>{s.because}</span>”
                    </span>
                    <div className="flex gap-1">
                      <button
                        type="button"
                        onClick={() => decide(s, "yes")}
                        aria-pressed={decided[s.chip] === "yes"}
                        aria-label={`ใช้เงื่อนไข ${s.label}`}
                        className={`flex h-11 w-11 items-center justify-center rounded-full ${decided[s.chip] === "yes" ? "bg-olive text-white" : "bg-cream"}`}
                      >
                        <Check size={18} aria-hidden />
                      </button>
                      <button
                        type="button"
                        onClick={() => decide(s, "no")}
                        aria-pressed={decided[s.chip] === "no"}
                        aria-label={`ไม่ใช้เงื่อนไข ${s.label}`}
                        className={`flex h-11 w-11 items-center justify-center rounded-full ${decided[s.chip] === "no" ? "bg-ink text-white" : "bg-cream"}`}
                      >
                        <X size={18} aria-hidden />
                      </button>
                    </div>
                  </div>
                ))}
                {pending.length > 1 && (
                  <Button size="sm" variant="ghost" onClick={() => pending.forEach((s) => decide(s, "yes"))}>
                    ยืนยันทั้งหมดที่เหลือ ({pending.length})
                  </Button>
                )}
              </div>
            )}
            {parsed.excluded.length > 0 && (
              <p className="text-xs text-ink-soft">ตีความว่าไม่ต้องการ: {parsed.excluded.map((s) => s.label).join(", ")} — ระบบจะไม่เพิ่มหมวดนี้ให้</p>
            )}
            {parsed.unparsed.length > 0 && (
              <div className="rounded-2xl bg-warn-bg p-3 text-sm">
                <p className="font-semibold">ยังตีความไม่ได้: {parsed.unparsed.map((u) => `“${u}”`).join(", ")}</p>
                <p className="mt-1 text-xs">กำหนดเงื่อนไขเองผ่านชิปด้านล่างได้</p>
              </div>
            )}
            {parsed.suggestions.length === 0 && parsed.unparsed.length === 0 && <p className="text-sm text-ink-soft">ไม่พบเงื่อนไขในข้อความ</p>}
          </div>
        )}
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-bold">เงื่อนไขและความชอบ</h2>
        <div className="flex flex-wrap gap-2">
          <Chip active={input.indoorOnly} onClick={() => update({ indoorOnly: !input.indoorOnly })}>
            ในร่มเท่านั้น
          </Chip>
          <Chip active={input.requireCafe} onClick={() => update({ requireCafe: !input.requireCafe })}>
            ต้องมีคาเฟ่
          </Chip>
          <Chip active={input.lowWalk} onClick={() => update({ lowWalk: !input.lowWalk })}>
            อยากเดินน้อย
          </Chip>
          <Chip active={input.photo} onClick={() => update({ photo: !input.photo })}>
            มุมถ่ายรูป
          </Chip>
          <Chip active={input.includeLunch} onClick={() => update({ includeLunch: !input.includeLunch })}>
            รวมมื้อกลางวัน
          </Chip>
        </div>
        <p className="text-xs text-ink-soft">“ในร่มเท่านั้น” และ “ต้องมีคาเฟ่” เป็นเงื่อนไขบังคับ ระบบจะไม่ผ่อนเองโดยไม่ถามคุณ</p>
      </section>
    </div>
  );
}

/* ───────── ขั้นที่ 2 ───────── */



function StepSettings({ input, update, errors }: { input: TripInput; update: (p: Partial<TripInput>) => void; errors: Record<string, string> }) {
  const today = todayBangkok();
  const days = Array.from({ length: 7 }, (_, i) => addDays(today, i));
  const [cal, setCal] = useState(false);
  const perPerson = Math.round(input.budget / Math.max(1, input.people));
  const starts = NODES.filter((n) => n.isStartPoint);

  return (
    <div className="space-y-5">
      <section className="space-y-2">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold">วันเที่ยว</h2>
          <Button size="sm" variant="ghost" onClick={() => setCal(true)}>
            <CalendarDays size={16} aria-hidden /> เปิดปฏิทิน
          </Button>
        </div>
        <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4" role="radiogroup" aria-label="เลือกวัน 7 วันข้างหน้า">
          {days.map((d) => {
            const on = input.date === d;
            return (
              <button
                key={d}
                type="button"
                role="radio"
                aria-checked={on}
                aria-label={dateThai(d)}
                onClick={() => {
                  // เลือก "วันนี้" แล้วเวลาเริ่มผ่านไปแล้ว → ขยับเวลาเริ่มให้เอง
                  const min = d === today ? earliestStartToday() : 0;
                  if (input.start < min && min <= 22 * 60) update({ date: d, start: min, end: Math.min(23 * 60, Math.max(input.end, min + 180)) });
                  else update({ date: d });
                }}
                className={`flex min-h-[72px] w-14 shrink-0 flex-col items-center justify-center rounded-[20px] ${on ? "bg-yellow" : "bg-surface ring-1 ring-line"}`}
              >
                <span className="text-xs">{dayShort(d)}</span>
                <span className="num text-xl font-bold">{dayNum(d)}</span>
              </button>
            );
          })}
        </div>
        <p className="text-sm text-ink-soft">{dateThai(input.date)}</p>
      </section>

      <div className="grid grid-cols-2 gap-3">
        <Field label="เวลาเริ่ม" htmlFor="start" error={errors.start}>
          <select id="start" className={inputCls} value={input.start} onChange={(e) => update({ start: Number(e.target.value) })}>
            {TIMES.map((t) => (
              <option key={t} value={t} disabled={input.date === today && t < earliestStartToday()}>
                {hhmm(t)}
              </option>
            ))}
          </select>
        </Field>
        <Field label="เวลาจบ" htmlFor="end" error={errors.end}>
          <select id="end" className={inputCls} value={input.end} onChange={(e) => update({ end: Number(e.target.value) })}>
            {TIMES.map((t) => (
              <option key={t} value={t}>
                {hhmm(t)}
              </option>
            ))}
          </select>
        </Field>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="จุดเริ่มต้น" htmlFor="sp">
          <select id="sp" className={inputCls} value={input.startPoint} onChange={(e) => update({ startPoint: e.target.value, endPoint: input.endPoint ? e.target.value : null })}>
            {starts.map((n) => (
              <option key={n.id} value={n.id}>
                {tx(n.name)}
              </option>
            ))}
          </select>
        </Field>
        <Field label="จุดสิ้นสุด" htmlFor="ep" hint="กำหนดแล้วระบบรวมขากลับในเวลาและงบ">
          <select id="ep" className={inputCls} value={input.endPoint ?? ""} onChange={(e) => update({ endPoint: e.target.value || null })}>
            <option value="">ไม่กำหนดขากลับ</option>
            {starts.map((n) => (
              <option key={n.id} value={n.id}>
                {tx(n.name)}
              </option>
            ))}
          </select>
        </Field>
      </div>

      <Field label="ย่าน" htmlFor="cl">
        <select id="cl" className={inputCls} value={input.clusterPref} onChange={(e) => update({ clusterPref: e.target.value as TripInput["clusterPref"] })}>
          <option value="any">ให้ระบบเลือกจากเส้นทาง</option>
          {CLUSTERS.map((c) => (
            <option key={c.id} value={c.id}>
              {tx(c.name)}
            </option>
          ))}
        </select>
      </Field>

      <section className="grid gap-4 rounded-[24px] bg-surface p-4 ring-1 ring-line sm:grid-cols-2">
        <div className="space-y-2">
          <p className="text-sm font-semibold">จำนวนคน</p>
          <Stepper
            label="จำนวนคน"
            value={input.people}
            min={1}
            max={12}
            onChange={(v) => update({ people: v, budget: input.budgetMode === "perPerson" ? perPerson * v : input.budget })}
          />
        </div>
        <div className="space-y-2">
          <div className="flex gap-1" role="radiogroup" aria-label="รูปแบบงบ">
            {(
              [
                ["total", "งบรวมทั้งกลุ่ม"],
                ["perPerson", "งบต่อคน"],
              ] as const
            ).map(([v, l]) => (
              <Chip key={v} role="radio" aria-checked={input.budgetMode === v} active={input.budgetMode === v} onClick={() => update({ budgetMode: v })}>
                {l}
              </Chip>
            ))}
          </div>
          <label htmlFor="budget" className="sr-only">
            จำนวนเงิน (บาท)
          </label>
          <input
            id="budget"
            type="number"
            inputMode="numeric"
            min={0}
            step={50}
            className={`${inputCls} num`}
            value={input.budgetMode === "total" ? input.budget : perPerson}
            onChange={(e) => {
              const v = Math.max(0, Number(e.target.value) || 0);
              update({ budget: input.budgetMode === "total" ? v : v * input.people });
            }}
          />
          <p className="num text-xs text-ink-soft">
            = งบรวม {baht(input.budget)} · ต่อคน {baht(perPerson)}
          </p>
        </div>
      </section>

      <Field label="วิธีเดินทาง" htmlFor="mode">
        <select id="mode" className={inputCls} value={input.mode} onChange={(e) => update({ mode: e.target.value as TripInput["mode"] })}>
          <option value="auto">เดิน + รถไฟฟ้า/รถเมล์ (เลือกให้ตามระยะ)</option>
          <option value="walk_transit">เดิน + ขนส่งสาธารณะ</option>
          <option value="taxi">แท็กซี่/รถรับจ้าง</option>
        </select>
      </Field>

      <section className="space-y-2">
        <p className="text-sm font-semibold">จำนวนกิจกรรมสูงสุด (รวมมื้ออาหาร/คาเฟ่)</p>
        <div className="flex flex-wrap gap-2">
          {[2, 3, 4, 5].map((n) => (
            <Chip key={n} active={input.pace === n} onClick={() => update({ pace: n })}>
              {n} กิจกรรม{n === 3 ? " · กำลังดี" : n === 2 ? " · สบาย" : n === 5 ? " · แน่น" : ""}
            </Chip>
          ))}
        </div>
      </section>

      <Sheet open={cal} onClose={() => setCal(false)} title="เลือกวันจากปฏิทิน">
        <Field label="วันที่" htmlFor="datefull">
          <input
            id="datefull"
            type="date"
            min={today}
            className={inputCls}
            value={input.date}
            onChange={(e) => e.target.value && update({ date: e.target.value })}
          />
        </Field>
        <Button className="mt-4 w-full" onClick={() => setCal(false)}>
          ใช้วันนี้
        </Button>
      </Sheet>
    </div>
  );
}

/* ───────── ไม่มีแผนที่ผ่านเงื่อนไข ───────── */

function NoPlan({
  input,
  result,
  onApply,
}: {
  input: TripInput;
  result: ReturnType<typeof generatePlan>;
  onApply: (p: Partial<TripInput>) => void;
}) {
  const [confirm, setConfirm] = useState<null | (typeof result.diagnosis.suggestions)[number]>(null);
  return (
    <div className="space-y-4">
      <div className="rounded-[24px] bg-danger-bg p-4">
        <p className="text-lg font-bold text-danger">ยังไม่มีแผนที่ผ่านทุกเงื่อนไข</p>
        <p className="mt-1 text-sm">
          {dateThai(input.date)} · {hhmm(input.start)}–{hhmm(input.end)} · {input.people} คน · งบ {baht(input.budget)}
        </p>
      </div>
      {result.diagnosis.removed.length > 0 && (
        <section>
          <h2 className="mb-2 text-base font-bold">กิจกรรมที่ถูกคัดออก</h2>
          <ul className="space-y-1 text-sm">
            {result.diagnosis.removed.map((r) => (
              <li key={r.reason} className="flex justify-between rounded-2xl bg-surface px-3 py-2 ring-1 ring-line">
                <span>{r.label}</span>
                <span className="num font-bold">{r.count} รายการ</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {result.diagnosis.blockers.length > 0 && (
        <section>
          <h2 className="mb-2 text-base font-bold">เงื่อนไขที่ติด</h2>
          <ul className="list-disc space-y-1 pl-5 text-sm">
            {result.diagnosis.blockers.map((b) => (
              <li key={b}>{b}</li>
            ))}
          </ul>
        </section>
      )}
      <section>
        <h2 className="mb-2 text-base font-bold">ทางเลือกที่ลองได้</h2>
        <div className="grid gap-2 sm:grid-cols-2">
          {result.diagnosis.suggestions.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => (s.relaxesHard ? setConfirm(s) : onApply(s.patch))}
              className="flex min-h-14 items-center gap-3 rounded-[20px] bg-surface p-3 text-left ring-1 ring-line hover:ring-gold"
            >
              <Sparkles size={18} className="text-orange-ink" aria-hidden />
              <span className="flex-1">
                <span className="block font-semibold">{s.label}</span>
                <span className="block text-xs text-ink-soft">{s.detail}</span>
              </span>
            </button>
          ))}
        </div>
      </section>
      <Sheet open={!!confirm} onClose={() => setConfirm(null)} title="ยืนยันการผ่อนเงื่อนไข">
        <p className="text-sm">
          “{confirm?.label}” เป็นการผ่อนเงื่อนไขที่คุณตั้งไว้ ระบบจะจัดแผนใหม่หลังคุณยืนยันเท่านั้น
        </p>
        <div className="mt-4 flex gap-2">
          <Button variant="soft" className="flex-1" onClick={() => setConfirm(null)}>
            ยกเลิก
          </Button>
          <Button
            className="flex-1"
            onClick={() => {
              if (confirm) onApply(confirm.patch);
              setConfirm(null);
            }}
          >
            ยืนยันและจัดใหม่
          </Button>
        </div>
      </Sheet>
    </div>
  );
}

/* ───────── เลือกจากหลายแผน ───────── */

function PlanOptionsPicker({ options, value, onChange }: { options: PlanOption[]; value: PlanOptionId; onChange: (id: PlanOptionId) => void }) {
  return (
    <section aria-labelledby="opt-title" className="space-y-2">
      <div className="flex items-end justify-between gap-2">
        <h2 id="opt-title" className="text-base font-bold">
          เลือกแผนที่ชอบ ({options.length} แบบ)
        </h2>
      </div>
      <div role="radiogroup" aria-label="แผนให้เลือก" className="no-scrollbar -mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1">
        {options.map((o) => {
          const t = o.timeline;
          const on = o.id === value;
          return (
            <button
              key={o.id}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => onChange(o.id)}
              className={`w-[230px] shrink-0 snap-start rounded-[24px] p-4 text-left transition-colors ${on ? "bg-olive text-white" : "bg-surface ring-1 ring-line hover:ring-gold"}`}
            >
              <div className="flex items-center gap-2">
                <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${on ? "bg-yellow text-ink" : "bg-cream text-ink"}`}>{o.label}</span>
                {on && <Check size={16} aria-hidden />}
              </div>
              <p className="num mt-3 text-xl font-bold leading-tight">
                {hhmm(t.entries[0]?.legStart ?? 0)}–{hhmm(t.finish)}
              </p>
              <p className={`num mt-0.5 text-sm ${on ? "text-white/85" : "text-ink-soft"}`}>
                {t.entries.length} กิจกรรม · {bahtRange(t.budget.perPersonMin, t.budget.perPersonMax)}/คน
              </p>
              <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="กิจกรรมในแผน">
                {t.entries.map((e, i) => (
                  <li
                    key={i}
                    title={tx(e.activity.name)}
                    className={`rounded-full px-2.5 py-1 text-xs font-semibold ${on ? "bg-white/15 text-white" : "bg-cream text-ink"}`}
                  >
                    {shortName(e.activity)}
                  </li>
                ))}
              </ul>
            </button>
          );
        })}
      </div>
    </section>
  );
}
