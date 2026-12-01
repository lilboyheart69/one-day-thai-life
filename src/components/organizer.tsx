"use client";

import { BarChart3, CalendarClock, Megaphone, Presentation } from "lucide-react";
import { useState } from "react";
import { baht, CATEGORY_META } from "@/lib/format";
import { organizerLeadSchema } from "@/lib/schemas";
import type { CategoryId } from "@/lib/types";
import { useStore } from "./store";
import { Badge, Button, Chip, Field, inputCls, ScreenHeader } from "./ui";

const PRICE = 1200;
const RATES = [0.05, 0.08, 0.1];

export function OrganizerScreen() {
  const { addLead, leads, showToast } = useStore();
  const [present, setPresent] = useState(false);
  const [f, setF] = useState({
    name: "",
    business: "",
    category: "craft" as CategoryId,
    area: "",
    contact: "",
    slots: "",
    cutoffHours: 24,
    refundBeforePct: 100,
    refundAfterPct: 0,
    substituteAllowed: true,
    reschedule: "",
    belowMinimum: "",
    consent: false,
  });
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [done, setDone] = useState(false);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const r = organizerLeadSchema.safeParse({ ...f, at: new Date().toISOString() });
    if (!r.success) {
      const m: Record<string, string> = {};
      r.error.issues.forEach((i) => (m[String(i.path[0])] = i.message));
      setErrs(m);
      return;
    }
    setErrs({});
    addLead(r.data);
    setDone(true);
    showToast("บันทึกในเครื่องสำหรับเดโมแล้ว");
  };

  return (
    <div className="space-y-5">
      <ScreenHeader title="สำหรับผู้จัดกิจกรรม" subtitle="ร้าน เวิร์กช็อป และชุมชนท้องถิ่นในกรุงเทพฯ" onBack={() => history.back()} />

      <section className="rounded-[28px] bg-yellow p-5">
        <h2 className="text-xl font-extrabold">เติมรอบว่าง ด้วยลูกค้าที่สนใจตรงหมวด</h2>
        <p className="mt-1 text-sm">ผู้จัดกำหนดราคาและที่นั่งเอง ยืนยันรอบและรับชำระผ่านช่องทางของผู้จัด แพลตฟอร์มส่งต่อลูกค้าและรายงานยอดส่งต่อ</p>
      </section>

      <ul className="grid gap-3 sm:grid-cols-3">
        {[
          { icon: Megaphone, t: "เข้าถึงคนที่สนใจตรงหมวด", d: "ผู้ใช้เลือกความสนใจและงบก่อน ระบบเสนอกิจกรรมที่ตรงเงื่อนไข" },
          { icon: BarChart3, t: "ได้ข้อมูลการส่งต่อ", d: "เห็นจำนวนครั้งที่กดดูช่องทางจองแยกจากการจองที่ยืนยัน" },
          { icon: CalendarClock, t: "ช่วยเติมรอบว่าง", d: "ปิดรอบชั่วคราวได้ ไม่มีค่าแรกเข้าในช่วงนำร่อง" },
        ].map(({ icon: I, t, d }) => (
          <li key={t} className="rounded-[24px] bg-surface p-4 ring-1 ring-line">
            <I className="text-orange-ink" aria-hidden />
            <p className="mt-2 font-bold">{t}</p>
            <p className="text-sm text-ink-soft">{d}</p>
          </li>
        ))}
      </ul>

      <section className="rounded-[24px] bg-surface p-4 ring-1 ring-line">
        <div className="flex items-center gap-2">
          <Presentation size={18} aria-hidden />
          <h2 className="flex-1 font-bold">ตัวอย่างค่าคอมมิชชัน</h2>
          <Chip active={present} onClick={() => setPresent(!present)}>
            โหมดพรีเซนต์
          </Chip>
        </div>
        {present ? (
          <div className="mt-3 space-y-2">
            <Badge tone="warn">สมมติฐานเพื่ออธิบาย ไม่ใช่ผลทดลองจริง</Badge>
            <table className="num w-full text-sm">
              <caption className="sr-only">ค่าคอมมิชชันต่อผู้เข้าร่วมจากราคา ฿1,200</caption>
              <thead>
                <tr className="text-left text-ink-soft">
                  <th className="py-1 font-medium">อัตรา (ข้อเสนอทดลอง)</th>
                  <th className="py-1 font-medium">แพลตฟอร์ม/คน</th>
                  <th className="py-1 font-medium">ร้านได้รับ/คน</th>
                </tr>
              </thead>
              <tbody>
                {RATES.map((r) => (
                  <tr key={r} className="border-t border-line">
                    <td className="py-2 font-bold">{Math.round(r * 100)}%</td>
                    <td>{baht(PRICE * r)}</td>
                    <td>{baht(PRICE * (1 - r))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="text-xs text-ink-soft">
              สมมติฐาน: ราคากิจกรรม ฿1,200/คน เท่าราคาหน้าร้าน ไม่บวกราคาลูกค้า คิดเฉพาะการจองที่ผู้จัดยืนยัน ควรเทียบกับ CAC ของร้านเองในช่องทางเทียบเคียงก่อนตัดสินใจ
            </p>
          </div>
        ) : (
          <p className="mt-2 text-sm text-ink-soft">เปิดโหมดพรีเซนต์เพื่อดูตารางตัวอย่างพร้อมสมมติฐาน</p>
        )}
      </section>

      <section className="rounded-[24px] bg-surface p-4 ring-1 ring-line" aria-labelledby="lead-title">
        <h2 id="lead-title" className="font-bold">
          แสดงความสนใจร่วมทดลอง
        </h2>
        <p className="mt-1 text-xs text-ink-soft">
          ปลายทางข้อมูล: <b>บันทึกในเครื่องสำหรับเดโม</b> ยังไม่มีระบบรับฟอร์มจริง ข้อมูลไม่ถูกส่งออกจากเบราว์เซอร์นี้
        </p>
        {done ? (
          <div className="mt-3 rounded-2xl bg-ok-bg p-4 text-sm text-ok">
            <p className="font-bold">บันทึกในเครื่องสำหรับเดโมแล้ว</p>
            <p>ทั้งหมด {leads.length} รายการในเบราว์เซอร์นี้ · ยังไม่มีการติดต่อกลับอัตโนมัติ</p>
            <Button size="sm" variant="soft" className="mt-2" onClick={() => setDone(false)}>
              กรอกอีกรายการ
            </Button>
          </div>
        ) : (
          <form className="mt-3 grid gap-3 sm:grid-cols-2" onSubmit={submit} noValidate>
            <Field label="ชื่อผู้ติดต่อ" htmlFor="o-name" error={errs.name}>
              <input id="o-name" className={inputCls} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
            </Field>
            <Field label="ชื่อกิจการ/สตูดิโอ" htmlFor="o-biz" error={errs.business}>
              <input id="o-biz" className={inputCls} value={f.business} onChange={(e) => setF({ ...f, business: e.target.value })} />
            </Field>
            <Field label="หมวดกิจกรรม" htmlFor="o-cat">
              <select id="o-cat" className={inputCls} value={f.category} onChange={(e) => setF({ ...f, category: e.target.value as CategoryId })}>
                {(Object.keys(CATEGORY_META) as CategoryId[]).map((c) => (
                  <option key={c} value={c}>
                    {CATEGORY_META[c].label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="ย่าน" htmlFor="o-area" error={errs.area}>
              <input id="o-area" className={inputCls} value={f.area} onChange={(e) => setF({ ...f, area: e.target.value })} placeholder="เช่น บรรทัดทอง" />
            </Field>
            <Field label="ช่องทางติดต่อ" htmlFor="o-contact" error={errs.contact}>
              <input id="o-contact" className={inputCls} value={f.contact} onChange={(e) => setF({ ...f, contact: e.target.value })} placeholder="อีเมล / LINE / เบอร์โทร" />
            </Field>
            <Field label="รอบที่เปิดโดยประมาณ (ไม่บังคับ)" htmlFor="o-slots">
              <input id="o-slots" className={inputCls} value={f.slots} onChange={(e) => setF({ ...f, slots: e.target.value })} placeholder="เช่น ส–อา 10:00, 14:00" />
            </Field>
            <fieldset className="space-y-3 rounded-[20px] bg-cream/40 p-3 sm:col-span-2">
              <legend className="px-1 text-sm font-bold">นโยบายเมื่อลูกค้าเปลี่ยนแปลงการจอง</legend>
              <p className="text-xs text-ink-soft">แสดงให้ลูกค้าเห็นก่อนจอง และใช้ประเมินผลเมื่อลดจำนวนคน ยกเลิก หรือขอเลื่อนรอบ</p>
              <div className="grid gap-3 sm:grid-cols-3">
                <Field label="ต้องแจ้งล่วงหน้า (ชม.)" htmlFor="o-cut" error={errs.cutoffHours}>
                  <input id="o-cut" type="number" min={0} max={168} className={`${inputCls} num`} value={f.cutoffHours} onChange={(e) => setF({ ...f, cutoffHours: Number(e.target.value) })} />
                </Field>
                <Field label="คืนเงินถ้าแจ้งทัน (%)" htmlFor="o-rb" error={errs.refundBeforePct}>
                  <input id="o-rb" type="number" min={0} max={100} className={`${inputCls} num`} value={f.refundBeforePct} onChange={(e) => setF({ ...f, refundBeforePct: Number(e.target.value) })} />
                </Field>
                <Field label="คืนเงินถ้าแจ้งไม่ทัน (%)" htmlFor="o-ra" error={errs.refundAfterPct}>
                  <input id="o-ra" type="number" min={0} max={100} className={`${inputCls} num`} value={f.refundAfterPct} onChange={(e) => setF({ ...f, refundAfterPct: Number(e.target.value) })} />
                </Field>
              </div>
              <label className="flex min-h-11 items-center gap-3 text-sm">
                <input type="checkbox" className="h-5 w-5 accent-olive" checked={f.substituteAllowed} onChange={(e) => setF({ ...f, substituteAllowed: e.target.checked })} />
                ให้คนอื่นมาแทนผู้ที่มาไม่ได้
              </label>
              <Field label="เงื่อนไขเลื่อนรอบ" htmlFor="o-rs" error={errs.reschedule}>
                <input id="o-rs" className={inputCls} value={f.reschedule} onChange={(e) => setF({ ...f, reschedule: e.target.value })} placeholder="เช่น เลื่อนได้ 1 ครั้ง แจ้งก่อน 24 ชม." />
              </Field>
              <Field label="ถ้าจำนวนคนต่ำกว่าขั้นต่ำ ร้านจะทำอย่างไร (ไม่บังคับ)" htmlFor="o-bm">
                <input id="o-bm" className={inputCls} value={f.belowMinimum} onChange={(e) => setF({ ...f, belowMinimum: e.target.value })} placeholder="เช่น รวมกับกลุ่มอื่น / เลื่อนรอบ / คืนเงินเต็ม" />
              </Field>
            </fieldset>
            <div className="sm:col-span-2">
              <label className="flex min-h-11 items-start gap-3 text-sm">
                <input type="checkbox" className="mt-1 h-5 w-5 accent-olive" checked={f.consent} onChange={(e) => setF({ ...f, consent: e.target.checked })} />
                ยินยอมให้เก็บข้อมูลนี้เพื่อใช้ติดต่อกลับเรื่องการทดลอง (เก็บเท่าที่จำเป็น)
              </label>
              {errs.consent && (
                <p className="text-xs font-semibold text-danger" role="alert">
                  {errs.consent}
                </p>
              )}
            </div>
            <Button type="submit" className="sm:col-span-2">
              บันทึกความสนใจ
            </Button>
          </form>
        )}
      </section>
    </div>
  );
}
