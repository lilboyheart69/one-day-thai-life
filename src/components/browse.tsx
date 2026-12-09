"use client";
import { isWalkIn } from "@/lib/booking";

import {
  CalendarPlus,
  Clock,
  ExternalLink,
  Flame,
  Heart,
  Info,
  MapPin,
  Search,
  SlidersHorizontal,
  Sparkles,
  Store,
  Users,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { getLocale, setLocale } from "@/lib/i18n";
import { ACTIVITIES, activityById } from "@/data/activities";
import { bestInsert } from "@/lib/engine";
import {
  baht,
  CATEGORY_META,
  dateThai,
  durationText,
  hhmm,
  HOME_CATEGORIES,
  scheduleText,
  priceText,
  pricePerPersonMin,
  tx,
} from "@/lib/format";
import { computeTimeline } from "@/lib/timeline";
import { sinceText, todayISO, trendFresh, trendingActivities } from "@/lib/trends";
import type { Activity, CategoryId, ClusterId } from "@/lib/types";
import { CLUSTERS } from "@/data/places";
import { CategoryArt, GalleryTile, primaryCategory, SCENES, sceneOf } from "./illustrations";
import { RouteMap } from "./route";
import { session } from "./session";
import { go, useStore } from "./store";
import { Badge, Button, Chip, inputCls, LinkButton, ScreenHeader, Sheet, StatusRow } from "./ui";

/* ───────── การ์ดกิจกรรม ───────── */

export function FavButton({ id, name }: { id: string; name: string }) {
  const { favorites, toggleFavorite, showToast } = useStore();
  const on = favorites.includes(id);
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={on ? `เอา ${name} ออกจากรายการบันทึก` : `บันทึก ${name}`}
      onClick={(e) => {
        e.stopPropagation();
        toggleFavorite(id);
        showToast(on ? "เอาออกจากบันทึกไว้แล้ว" : "บันทึกไว้แล้ว");
      }}
      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${on ? "bg-orange text-ink" : "bg-cream text-ink"}`}
    >
      <Heart size={18} fill={on ? "currentColor" : "none"} aria-hidden />
    </button>
  );
}

export function ActivityCard({ a, extra }: { a: Activity; extra?: React.ReactNode }) {
  return (
    <article className="flex gap-3 rounded-[24px] bg-surface p-3 shadow-[0_1px_0_#ece3d3] ring-1 ring-line">
      <div className="relative flex h-[88px] w-[88px] shrink-0 items-center justify-center overflow-hidden rounded-[20px] bg-cream">
        {a.photos?.[0] ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element -- static export, ภาพจาก Commons */}
            <img src={a.photos[0].src} alt={a.photos[0].alt} loading="lazy" className="h-full w-full object-cover" />
            {a.photos[0].standIn && (
              <span className="absolute inset-x-0 bottom-0 bg-ink/70 py-0.5 text-center text-[10px] font-semibold text-white">ภาพตัวอย่าง</span>
            )}
          </>
        ) : (
          <CategoryArt cat={primaryCategory(a)} size={64} bg="#fff6dc" />
        )}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-start gap-2">
          <a href={`#activity-${a.id}`} className="flex min-h-11 min-w-0 flex-1 items-center rounded-lg">
            <h3 className="text-[15px] font-bold leading-snug">
              {a.trend && trendFresh(a, todayISO()) && (
                <span className="mr-1.5 inline-flex -translate-y-px items-center gap-0.5 rounded-full bg-orange px-2 py-0.5 align-middle text-[11px] font-bold text-ink">
                  <Flame size={11} aria-hidden /> มาแรง
                </span>
              )}
              {tx(a.name)}
            </h3>
          </a>
          <FavButton id={a.id} name={tx(a.name)} />
        </div>
        <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-ink-soft">
          <span className="inline-flex items-center gap-1">
            <MapPin size={12} aria-hidden />
            {a.district ? `เขต${a.district} · ` : ""}
            {tx(a.area)}
          </span>
          {a.access?.station && <span>ใกล้ {a.access.station}</span>}
          <span className="inline-flex items-center gap-1">
            <Clock size={12} aria-hidden />
            {durationText(a.durationMin)}
          </span>
          <span>{a.indoor === "indoor" ? "ในร่ม" : a.indoor === "outdoor" ? "กลางแจ้ง" : "ในร่มบางส่วน"}</span>
        </p>
        <p className="num mt-1 text-[15px] font-bold">{priceText(a.price)}</p>
        <div className="mt-1.5">
          <StatusRow a={a} compact />
        </div>
        {extra}
      </div>
    </article>
  );
}

/* ───────── มาแรงช่วงนี้ ───────── */

function TrendingSection() {
  const today = todayISO();
  const items = trendingActivities(today);
  if (!items.length) return null;
  return (
    <section aria-labelledby="trend-title" className="space-y-3">
      <div>
        <h2 id="trend-title" className="flex items-center gap-1.5 text-lg font-bold">
          <Flame size={20} className="text-orange-ink" aria-hidden /> มาแรงช่วงนี้
        </h2>
        <p className="text-xs text-ink-soft">คัดจากข่าวและสื่อท่องเที่ยว · ทุกอันมีที่มาให้กดดู</p>
      </div>
      <div className="no-scrollbar -mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1">
        {items.map((a) => (
          <a
            key={a.id}
            href={`#activity-${a.id}`}
            className="flex w-[260px] shrink-0 snap-start flex-col rounded-[24px] bg-surface p-4 ring-1 ring-line hover:ring-gold"
          >
            {(() => {
              const k = sceneOf(a.gallery);
              if (!k) return null;
              const Scene = SCENES[k];
              return (
                <div className="-mx-1 -mt-1 mb-3 aspect-[16/9] overflow-hidden rounded-[18px]">
                  <Scene className="h-full w-full" title={`ภาพประกอบ ${tx(a.name)}`} />
                </div>
              );
            })()}
            <div className="flex items-center justify-between">
              {sceneOf(a.gallery) ? <span /> : <CategoryArt cat={primaryCategory(a)} size={44} bg="#fff6dc" />}
              <span className="rounded-full bg-cream px-2 py-1 text-[11px] font-semibold">กระแสตั้งแต่ {sinceText(a.trend!.since)}</span>
            </div>
            <h3 className="mt-2 font-bold leading-snug">{tx(a.name)}</h3>
            <p className="mt-1 line-clamp-3 text-xs text-ink-soft">{tx(a.trend!.reason)}</p>
            <p className="mt-auto flex flex-wrap gap-x-2 pt-2 text-xs">
              <span className="num font-bold">{priceText(a.price)}</span>
              <span className="text-ink-soft">
                {a.district ? `เขต${a.district}` : tx(a.area)} · {hhmm(a.schedule.type === "open" ? a.schedule.open : 0)} เป็นต้นไป
              </span>
            </p>
            <p className="mt-1 text-[11px] text-ink-soft">ที่มา {a.trend!.sources.length} แหล่ง · ตรวจ {dateThai(a.trend!.checkedAt)}</p>
          </a>
        ))}
      </div>
    </section>
  );
}

/* ───────── หน้าแรก ───────── */

// ภาพประกอบของทีม เริ่มที่ภาพที่ 4 ตามที่ทีมเลือก แล้วปัดต่อไปจนครบ 7 ภาพ
const HERO = [
  [4, "ถนนย่านเยาวราชตอนพลบค่ำ มองไปเห็นวัดอรุณ"],
  [5, "เสาชิงช้ายามค่ำ"],
  [6, "ยักษ์ทวารบาลหน้าหลังคาวัด"],
  [7, "เจดีย์ขาวกับพระพุทธรูปองค์ใหญ่ริมแม่น้ำ"],
  [1, "กำแพงพระบรมมหาราชวังยามเย็น"],
  [2, "วัดอรุณกับเรือในแม่น้ำเจ้าพระยา"],
  [3, "ถนนเยาวราชกับป้ายไฟยามค่ำ"],
] as const;

function LangToggle() {
  const [en, setEn] = useState(false);
  useEffect(() => setEn(getLocale() === "en"), []);
  return (
    <button
      type="button"
      data-no-translate
      onClick={() => setLocale(en ? "th" : "en")}
      className="min-h-9 rounded-full bg-surface px-3 py-2 text-sm font-semibold ring-1 ring-line"
      aria-label={en ? "เปลี่ยนเป็นภาษาไทย" : "Switch to English"}
    >
      {en ? "ไทย" : "EN"}
    </button>
  );
}

function HeroCarousel() {
  const [at, setAt] = useState(0);
  return (
    <div className="my-3">
      <div
        className="no-scrollbar flex snap-x snap-mandatory overflow-x-auto rounded-[20px]"
        aria-label="ภาพประกอบกรุงเทพฯ ปัดดูภาพถัดไป"
        onScroll={(e) => setAt(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}
      >
        {HERO.map(([n, alt]) => (
          // eslint-disable-next-line @next/next/no-img-element -- static export
          <img key={n} src={`hero/${n}.webp`} alt={alt} className="aspect-video w-full shrink-0 snap-center object-cover" />
        ))}
      </div>
      <div className="mt-2 flex justify-center gap-1.5" aria-hidden>
        {HERO.map(([n], i) => (
          <span key={n} className={`h-1.5 rounded-full transition-all ${i === at ? "w-4 bg-ink" : "w-1.5 bg-ink/30"}`} />
        ))}
      </div>
    </div>
  );
}

export function HomeScreen() {
  const { plans } = useStore();
  const latest = plans.find((p) => p.savedAt);
  const featured = ["leather-keychain", "jim-thompson-house", "oldtown-market-walk"].map((id) => activityById(id)!);
  return (
    <div className="space-y-6">
      <header className="flex items-center justify-between pt-5">
        <div>
          <p className="num text-[13px] font-bold tracking-[0.18em] text-olive">ONE DAY THAI LIFE</p>
        </div>
        <div className="flex items-center gap-2">
          <LangToggle />
          <span className="inline-flex items-center gap-1 rounded-full bg-surface px-3 py-2 text-sm font-semibold ring-1 ring-line">
            <MapPin size={15} className="text-orange-ink" aria-hidden />
            กรุงเทพฯ
          </span>
        </div>
      </header>

      <section>
        <h1 className="text-[32px] font-extrabold leading-[1.2] sm:text-[34px]">
          เที่ยวไทยหนึ่งวัน
          <br />
          ในแบบของคุณ
        </h1>
        <p className="mt-2 text-[15px] text-ink-soft">
          จัดแผนเที่ยวกรุงเทพฯ หนึ่งวันจากความชอบ เวลา งบ และข้อจำกัดของคุณ พร้อมบอกเวลาเดินทางและให้เปลี่ยนกิจกรรมได้ก่อนออกเที่ยว
        </p>
      </section>

      <section className="overflow-hidden rounded-[28px] bg-yellow p-5" aria-labelledby="cta-title">
        <h2 id="cta-title" className="text-2xl font-extrabold">
          มีวันว่าง ไปไหนดี?
        </h2>
        <p className="mt-1 text-sm">บอกความชอบ เวลา และงบ ระบบจัดแผนพร้อมเหตุผลและเวลาเดินทางให้</p>
        <HeroCarousel />
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button size="lg" className="flex-1" onClick={() => go("plan-new")}>
            <Sparkles size={18} aria-hidden />
            เริ่มวางแผน
          </Button>
          <Button size="lg" variant="outline" className="flex-1 border-olive/30 bg-[#fff6dc]" onClick={() => go("plan-demo")}>
            ลองแผนตัวอย่าง
          </Button>
        </div>
        <p className="mt-2 text-xs text-ink/80">แผนตัวอย่าง: บ้านจิม ทอมป์สัน → อาหารไทยย่านพระบรมมหาราชวัง → เวิร์กช็อป GIGIPAYNE → กาแฟริมน้ำ · แก้ได้ทุกช่อง</p>
      </section>

      <TrendingSection />

      {latest && (
        <a href={`#plan-${latest.id}`} className="flex items-center gap-3 rounded-[24px] bg-olive p-4 text-white transition-transform active:scale-[0.98]">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/15">
            <CalendarPlus size={22} aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-xs opacity-80">แผนล่าสุดของคุณ</p>
            <p className="truncate font-bold">{latest.title}</p>
            <p className="text-xs opacity-80">
              {latest.items.length} กิจกรรม · {latest.input.people} คน
            </p>
          </div>
          <span className="rounded-full bg-yellow px-3 py-1.5 text-xs font-bold text-ink">เปิดแผน</span>
        </a>
      )}

      <section aria-labelledby="cat-title">
        <h2 id="cat-title" className="mb-3 text-lg font-bold">
          เลือกตามหมวด
        </h2>
        <div className="grid grid-cols-3 gap-3 sm:grid-cols-6">
          {HOME_CATEGORIES.map((c) => (
            <a
              key={c}
              href={`#explore-${c}`}
              className="flex min-h-[112px] flex-col items-center justify-center gap-2 rounded-[22px] bg-surface p-2 text-center ring-1 ring-line hover:ring-gold"
            >
              <CategoryArt cat={c} size={52} />
              <span className="text-sm font-semibold leading-tight">{CATEGORY_META[c].label}</span>
            </a>
          ))}
        </div>
      </section>

      <section aria-labelledby="feat-title" className="space-y-3">
        <div className="flex items-end justify-between">
          <h2 id="feat-title" className="text-lg font-bold">
            กิจกรรมน่าลอง
          </h2>
          <a href="#explore" className="rounded-full px-2 py-2 text-sm font-semibold text-orange-ink">
            ดูทั้งหมด
          </a>
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          {featured.map((a) => (
            <ActivityCard key={a.id} a={a} />
          ))}
        </div>
      </section>

      <a href="#organizer" className="flex items-center gap-3 rounded-[24px] bg-cream p-4">
        <Store size={22} className="text-olive" aria-hidden />
        <div className="flex-1">
          <p className="font-bold">เป็นผู้จัดกิจกรรมหรือร้านท้องถิ่น?</p>
          <p className="text-sm text-ink-soft">ดูประโยชน์และแสดงความสนใจร่วมทดลอง</p>
        </div>
      </a>
    </div>
  );
}

/* ───────── สำรวจ ───────── */

type PriceBand = "entry" | "standard" | "premium" | "ask";
const PRICE_BANDS: { id: PriceBand; label: string }[] = [
  { id: "entry", label: "≤ ฿700" },
  { id: "standard", label: "฿701–2,000" },
  { id: "premium", label: "> ฿2,000" },
  { id: "ask", label: "สอบถามราคา" },
];
type DurBand = "short" | "mid" | "long";
const DUR_BANDS: { id: DurBand; label: string }[] = [
  { id: "short", label: "≤ 1 ชม." },
  { id: "mid", label: "1–2 ชม." },
  { id: "long", label: "> 2 ชม." },
];

const bandOf = (a: Activity): PriceBand => {
  const p = pricePerPersonMin(a.price, 1);
  if (p === null) return "ask";
  return p <= 700 ? "entry" : p <= 2000 ? "standard" : "premium";
};
const durOf = (a: Activity): DurBand => (a.durationMin <= 60 ? "short" : a.durationMin <= 120 ? "mid" : "long");

export function ExploreScreen({ initialCategory }: { initialCategory?: string }) {
  const [q, setQ] = useState("");
  const [cats, setCats] = useState<CategoryId[]>(
    initialCategory && initialCategory in CATEGORY_META ? [initialCategory as CategoryId] : [],
  );
  const [prices, setPrices] = useState<PriceBand[]>([]);
  const [durs, setDurs] = useState<DurBand[]>([]);
  const [areas, setAreas] = useState<ClusterId[]>([]);
  const [env, setEnv] = useState<"any" | "indoor" | "outdoor">("any");
  const [sort, setSort] = useState<"relevance" | "priceAsc" | "priceDesc" | "durAsc">("relevance");
  const [sheet, setSheet] = useState(false);

  const toggle = <T,>(arr: T[], v: T, set: (x: T[]) => void) => set(arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);

  const results = useMemo(() => {
    const qq = q.trim().toLowerCase();
    const r = ACTIVITIES.filter((a) => {
      if (qq && !`${tx(a.name)} ${a.name.en ?? ""} ${tx(a.area)} ${tx(a.address)}`.toLowerCase().includes(qq)) return false;
      if (cats.length && !a.categories.some((c) => cats.includes(c))) return false;
      if (prices.length && !prices.includes(bandOf(a))) return false;
      if (durs.length && !durs.includes(durOf(a))) return false;
      if (areas.length && !areas.includes(a.cluster)) return false;
      if (env === "indoor" && a.indoor !== "indoor") return false;
      if (env === "outdoor" && a.indoor === "indoor") return false;
      return true;
    });
    const pv = (a: Activity) => pricePerPersonMin(a.price, 1);
    if (sort === "priceAsc") r.sort((x, y) => (pv(x) ?? 1e9) - (pv(y) ?? 1e9));
    if (sort === "priceDesc") r.sort((x, y) => (pv(y) ?? -1) - (pv(x) ?? -1));
    if (sort === "durAsc") r.sort((x, y) => x.durationMin - y.durationMin);
    return r;
  }, [q, cats, prices, durs, areas, env, sort]);

  const activeCount = cats.length + prices.length + durs.length + areas.length + (env !== "any" ? 1 : 0);
  const clearAll = () => {
    setQ("");
    setCats([]);
    setPrices([]);
    setDurs([]);
    setAreas([]);
    setEnv("any");
    setSort("relevance");
  };

  return (
    <div className="space-y-4">
      <ScreenHeader title="สำรวจกิจกรรม" subtitle="กรุงเทพฯ · ข้อมูลเดโมและข้อมูลอ้างอิงสาธารณะ" />
      <div className="relative">
        <Search size={18} className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-ink-soft" aria-hidden />
        <label htmlFor="q" className="sr-only">
          ค้นหาด้วยชื่อหรือย่าน
        </label>
        <input
          id="q"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="ค้นหาชื่อกิจกรรมหรือย่าน เช่น สามย่าน"
          className={`${inputCls} rounded-full pl-11`}
        />
      </div>
      <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
        <Chip active={activeCount > 0} onClick={() => setSheet(true)} aria-haspopup="dialog">
          <SlidersHorizontal size={15} aria-hidden />
          ตัวกรอง{activeCount ? ` (${activeCount})` : ""}
        </Chip>
        {(Object.keys(CATEGORY_META) as CategoryId[]).map((c) => (
          <Chip key={c} active={cats.includes(c)} onClick={() => toggle(cats, c, setCats)}>
            {CATEGORY_META[c].label}
          </Chip>
        ))}
      </div>
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm text-ink-soft" aria-live="polite">
          พบ <span className="num font-bold text-ink">{results.length}</span> กิจกรรม
        </p>
        <div className="flex items-center gap-2">
          <label htmlFor="sort" className="text-sm text-ink-soft">
            เรียง
          </label>
          <select id="sort" value={sort} onChange={(e) => setSort(e.target.value as typeof sort)} className="min-h-11 rounded-full border border-line bg-surface px-3 text-sm">
            <option value="relevance">แนะนำ</option>
            <option value="priceAsc">ราคาน้อย → มาก</option>
            <option value="priceDesc">ราคามาก → น้อย</option>
            <option value="durAsc">ใช้เวลาน้อยก่อน</option>
          </select>
        </div>
      </div>
      {activeCount > 0 || q ? (
        <button type="button" onClick={clearAll} className="inline-flex min-h-11 items-center gap-1 rounded-full px-1 text-sm font-semibold text-orange-ink">
          <X size={15} aria-hidden /> ล้างตัวกรองทั้งหมด
        </button>
      ) : null}

      {results.length === 0 ? (
        <div className="rounded-[24px] bg-surface p-6 text-center ring-1 ring-line">
          <p className="text-lg font-bold">ไม่พบกิจกรรมที่ตรงทุกเงื่อนไข</p>
          <p className="mt-1 text-sm text-ink-soft">ลองลดตัวกรองบางข้อ เช่น ช่วงราคา หรือพื้นที่ หรือค้นหาด้วยคำที่สั้นลง</p>
          <Button variant="soft" className="mt-4" onClick={clearAll}>
            ล้างตัวกรอง
          </Button>
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {results.map((a) => (
            <ActivityCard key={a.id} a={a} />
          ))}
        </div>
      )}

      <Sheet open={sheet} onClose={() => setSheet(false)} title="ตัวกรอง">
        <div className="space-y-5">
          <FilterGroup label="งบต่อคน">
            {PRICE_BANDS.map((b) => (
              <Chip key={b.id} active={prices.includes(b.id)} onClick={() => toggle(prices, b.id, setPrices)}>
                {b.label}
              </Chip>
            ))}
          </FilterGroup>
          <FilterGroup label="ระยะเวลา">
            {DUR_BANDS.map((b) => (
              <Chip key={b.id} active={durs.includes(b.id)} onClick={() => toggle(durs, b.id, setDurs)}>
                {b.label}
              </Chip>
            ))}
          </FilterGroup>
          <FilterGroup label="พื้นที่">
            {CLUSTERS.map((c) => (
              <Chip key={c.id} active={areas.includes(c.id)} onClick={() => toggle(areas, c.id, setAreas)}>
                {tx(c.name)}
              </Chip>
            ))}
          </FilterGroup>
          <FilterGroup label="ในร่ม / กลางแจ้ง">
            {(
              [
                ["any", "ทั้งหมด"],
                ["indoor", "ในร่มทั้งหมด"],
                ["outdoor", "มีส่วนกลางแจ้ง"],
              ] as const
            ).map(([v, l]) => (
              <Chip key={v} active={env === v} onClick={() => setEnv(v)}>
                {l}
              </Chip>
            ))}
          </FilterGroup>
          <p className="text-xs text-ink-soft">ช่วงราคาเป็นตัวกรองที่ทีมเสนอ ไม่ใช่เกณฑ์จากงานวิจัยหรือราคาคู่ค้า</p>
          <div className="flex gap-2">
            <Button variant="soft" className="flex-1" onClick={clearAll}>
              ล้าง
            </Button>
            <Button className="flex-1" onClick={() => setSheet(false)}>
              ดู {results.length} รายการ
            </Button>
          </div>
        </div>
      </Sheet>
    </div>
  );
}

function FilterGroup({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-bold">{label}</legend>
      <div className="flex flex-wrap gap-2">{children}</div>
    </fieldset>
  );
}

/* ───────── รายละเอียดกิจกรรม ───────── */

export function ActivityDetail({ id }: { id: string }) {
  const a = activityById(id);
  const { logEvent } = useStore();
  const [addOpen, setAddOpen] = useState(false);
  const [bookOpen, setBookOpen] = useState(false);
  if (!a)
    return (
      <div className="pt-10 text-center">
        <p className="font-bold">ไม่พบกิจกรรมนี้</p>
        <Button className="mt-4" onClick={() => go("explore")}>
          กลับไปสำรวจ
        </Button>
      </div>
    );
  const s = a.schedule;
  return (
    <div className="space-y-5">
      <ScreenHeader title={tx(a.name)} onBack={() => history.back()} right={<FavButton id={a.id} name={tx(a.name)} />} />
      {a.photos?.length ? (
        <>
          <div className="no-scrollbar -mx-4 flex snap-x gap-3 overflow-x-auto px-4" aria-label="ภาพถ่ายสถานที่">
            {a.photos.map((p) => (
              <div key={p.src} className={a.photos!.length === 1 ? "w-full shrink-0 sm:w-[70%]" : "w-[78%] shrink-0 snap-start sm:w-[46%]"}>
                {/* eslint-disable-next-line @next/next/no-img-element -- static export, ภาพจาก Commons */}
                <img src={p.src} alt={p.alt} className="aspect-[4/3] w-full rounded-[20px] bg-cream object-cover" />
              </div>
            ))}
          </div>
          <p className="-mt-3 text-xs text-ink-soft">
            {a.photos.some((p) => p.standIn) && <strong className="font-semibold text-ink">ภาพตัวอย่างบรรยากาศ ไม่ใช่ภาพของสถานที่นี้ · </strong>}
            {a.photos.map((p, i) => (
              <span key={p.src}>
                {i > 0 && " · "}ภาพ: {p.credit} ·{" "}
                <a href={p.page} target="_blank" rel="noopener noreferrer" className="underline">
                  {p.license}
                  {p.page.includes("wikimedia.org") && " ผ่าน Wikimedia Commons"}
                </a>
              </span>
            ))}
          </p>
        </>
      ) : (
        <>
          <div className="no-scrollbar -mx-4 flex snap-x gap-3 overflow-x-auto px-4" aria-label="แกลเลอรีภาพประกอบ">
            {a.gallery.map((g, i) => (
              <div key={i} className={a.gallery.length === 1 ? "w-full shrink-0 sm:w-[70%]" : "w-[78%] shrink-0 snap-start sm:w-[46%]"}>
                <GalleryTile kind={g} i={i} label={`ภาพประกอบ ${tx(a.name)} ${i + 1}`} />
              </div>
            ))}
          </div>
          <p className="-mt-3 text-xs text-ink-soft">
            {sceneOf(a.gallery) ? "ภาพประกอบวาดขึ้นใหม่ — จะเพิ่มภาพจริงเมื่อได้รับอนุญาตจากเจ้าของภาพ" : "ภาพประกอบเชิงสัญลักษณ์ — ยังไม่ใช้ภาพจริงจนกว่าจะได้รับอนุญาตจากผู้จัด"}
          </p>
        </>
      )}

      <div className="space-y-2">
        <StatusRow a={a} />
        {a.name.en && <p className="num text-sm text-ink-soft">{a.name.en}</p>}
      </div>

      <dl className="grid grid-cols-2 gap-3">
        <Fact icon={<Clock size={16} />} label="ระยะเวลา" value={a.durationEstimated ? `ไม่ระบุ (ใช้ประมาณ ${durationText(a.durationMin)})` : durationText(a.durationMin)} />
        <Fact icon={<Info size={16} />} label="ราคา" value={priceText(a.price)} />
        <Fact
          icon={<CalendarPlus size={16} />}
          label={s.type === "slots" ? "รอบ" : s.type === "ask" ? "รอบ" : "เวลาเปิด"}
          value={a.hoursEstimated ? `ไม่ระบุ (ใช้ประมาณ ${scheduleText(s).replace(/^เปิด /, "")})` : scheduleText(s)}
        />
        <Fact icon={<Users size={16} />} label="ขนาดกลุ่ม" value={a.groupUnknown ? "ไม่ระบุ" : `${a.groupMin}–${a.groupMax} คน`} />
        <Fact icon={<MapPin size={16} />} label={a.district ? "เขต / ย่าน" : "ย่าน"} value={a.district ? `${a.district} · ${tx(a.area)}` : tx(a.area)} />
        <Fact icon={<Info size={16} />} label="สถานที่" value={a.indoor === "indoor" ? "ในร่ม" : a.indoor === "outdoor" ? "กลางแจ้ง" : "ในร่มบางส่วน"} />
      </dl>

      {a.priceNote && (
        <p className="-mt-2 text-sm text-ink-soft">
          ราคา: {tx(a.priceNote)}
        </p>
      )}
      {a.access && (
        <Section title="การเดินทาง">
          {a.access.station ? <>ใกล้ <b>{a.access.station}</b> · </> : null}
          {a.access.note}
          {a.access.source && <span className="text-ink-soft"> (ที่มา: {a.access.source})</span>}
        </Section>
      )}
      <Section title="รายละเอียด">{tx(a.description)}</Section>
      <Section title="จุดนัดพบ">
        {tx(a.meetingPoint)}
        <br />
        <span className="text-ink-soft">{tx(a.address)}</span>
      </Section>
      <Section title="เงื่อนไขการเข้าร่วม">{tx(a.conditions)}</Section>
      <Section title="ผู้จัด">
        {tx(a.organizer)} · <span className="text-ink-soft">{tx(a.contact)}</span>
      </Section>
      <section>
        <h2 className="mb-1 text-base font-bold">ถ้าต้องเปลี่ยนแปลงการจอง</h2>
        {a.changePolicy ? (
          a.changePolicy.bookingRequired ? (
            <ul className="space-y-1 text-[15px]">
              <li>• แจ้งก่อน {a.changePolicy.cutoffHours} ชม.: คืนเงินส่วนที่ลด/ยกเลิก {a.changePolicy.refundBeforePct}%</li>
              <li>• แจ้งไม่ทัน: คืน {a.changePolicy.refundAfterPct}%</li>
              <li>• ให้คนอื่นมาแทน: {a.changePolicy.substituteAllowed ? "ได้" : "ไม่ได้"}</li>
              <li>• เลื่อนรอบ: {a.changePolicy.reschedule}</li>
              {a.changePolicy.belowMinimum !== "-" && <li>• คนไม่ถึงขั้นต่ำ: {a.changePolicy.belowMinimum}</li>}
              {a.changePolicy.demo && <li className="text-xs text-ink-soft">นโยบายจำลองสำหรับเดโม ไม่ใช่นโยบายของร้านจริง</li>}
            </ul>
          ) : (
            <p className="text-[15px]">ไม่ต้องจองล่วงหน้า เปลี่ยนแผนได้เลย{a.changePolicy.demo ? " (ข้อมูลจำลอง)" : ""}</p>
          )
        ) : a.policy ? (
          <p className="text-[15px]">
            {tx(a.policy.text)}{" "}
            <a className="font-semibold text-orange-ink underline" href={a.policy.sourceUrl} target="_blank" rel="noreferrer">
              แหล่งยืนยัน
            </a>
          </p>
        ) : (
          <p className="text-[15px]">ยังไม่มีนโยบายที่ตรวจสอบได้ — ต้องสอบถามผู้จัดก่อนจอง</p>
        )}
      </section>
      {a.route && <RouteMap route={a.route} />}

      {a.trend && (
        <section className="rounded-[20px] bg-yellow/40 p-4 text-sm" aria-labelledby="why-trend">
          <h2 id="why-trend" className="flex items-center gap-1.5 font-bold">
            <Flame size={16} className="text-orange-ink" aria-hidden /> ทำไมมาแรง
          </h2>
          <p className="mt-1 text-[15px]">{tx(a.trend.reason)}</p>
          {a.trend.tip && <p className="mt-2"><span className="font-semibold">เคล็ดลับ:</span> {tx(a.trend.tip)}</p>}
          <p className="mt-2 text-xs text-ink-soft">
            เป็นกระแสตั้งแต่ {sinceText(a.trend.since)} · ตรวจล่าสุด {dateThai(a.trend.checkedAt)}
            {!trendFresh(a, todayISO()) && " · ⚠️ ข้อมูลเทรนด์เก่า ควรตรวจใหม่"}
          </p>
          <ul className="mt-2 flex flex-wrap gap-2">
            {a.trend.sources.map((src) => (
              <li key={src.url}>
                <a href={src.url} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-1 rounded-full bg-surface px-3 text-xs font-semibold text-olive ring-1 ring-line">
                  {src.label} <ExternalLink size={12} aria-hidden />
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
      <Section title="ที่มาข้อมูล">
        {a.source.url ? (
          <a className="font-semibold text-orange-ink underline" href={a.source.url} target="_blank" rel="noreferrer">
            {a.source.label}
          </a>
        ) : (
          a.source.label
        )}
        {a.checkedAt ? <span className="text-ink-soft"> · ตรวจล่าสุด {dateThai(a.checkedAt)}</span> : <span className="text-ink-soft"> · ยังไม่มีวันที่ตรวจ</span>}
      </Section>

      {isWalkIn(a) ? (
        <div className="rounded-[20px] bg-ok-bg p-4 text-sm">
          <p className="font-semibold">ไม่ต้องจอง · ไปได้เลย</p>
          <p className="mt-1 text-ink-soft">เดินเข้าได้ในช่วงเวลาเปิด จ่ายที่ร้านหรือหน้างาน{a.changePolicy?.demo ? " (ข้อมูลจำลอง)" : ""}</p>
        </div>
      ) : (
        <div className="rounded-[20px] bg-cream/70 p-4 text-sm">
          <p className="font-semibold">จองอย่างไร</p>
          <p className="mt-1 text-ink-soft">
            ผู้จัดเป็นผู้ยืนยันรอบและรับชำระผ่านช่องทางของผู้จัดเอง การเปิดช่องทางจองจากแอปยังไม่ใช่การจองสำเร็จ
          </p>
        </div>
      )}

      <div className="sticky-cta no-print sticky z-20 flex gap-2 rounded-full bg-canvas/90 p-1 backdrop-blur">
        <Button className="flex-1" onClick={() => setAddOpen(true)}>
          <CalendarPlus size={18} aria-hidden /> เพิ่มลงแผนเที่ยว
        </Button>
        {!isWalkIn(a) && (
          <Button variant="soft" className="flex-1" onClick={() => setBookOpen(true)}>
            <ExternalLink size={18} aria-hidden /> {a.bookingUrl ? "ส่งต่อการจอง" : "ส่งต่อการจอง (เดโม)"}
          </Button>
        )}
      </div>

      <AddToPlanSheet open={addOpen} onClose={() => setAddOpen(false)} activityId={a.id} />
      <Sheet open={bookOpen} onClose={() => setBookOpen(false)} title="ช่องทางจอง">
        {a.bookingUrl ? (
          <div className="space-y-3 text-sm">
            <p>ช่องทางนี้เป็นเว็บไซต์ทางการของผู้จัด (ตรวจเมื่อ {a.checkedAt ? dateThai(a.checkedAt) : "—"}) จะเปิดนอกแอป</p>
            <LinkButton
              href={a.bookingUrl}
              target="_blank"
              rel="noreferrer"
              className="w-full"
              onClick={() => logEvent({ type: "view_booking_channel", activityId: a.id, demo: false })}
            >
              เปิดเว็บไซต์ผู้จัด <ExternalLink size={16} aria-hidden />
            </LinkButton>
            <p className="text-ink-soft">แอปบันทึกเฉพาะเหตุการณ์ “กดดูช่องทางจอง” การจองสำเร็จต้องได้รับการยืนยันจากผู้จัด</p>
          </div>
        ) : (
          <div className="space-y-3 text-sm">
            <p className="font-semibold">ยังไม่มีช่องทางจองที่ตรวจสอบได้</p>
            <p className="text-ink-soft">
              กิจกรรมนี้เป็นข้อมูลเดโม ผู้จัดเป็นรายสมมติ จึงไม่มีลิงก์ภายนอก เมื่อเพิ่มลงแผนแล้ว สามารถดู “หน้าจำลองการส่งต่อจอง” ได้จากการ์ดในแผน
            </p>
          </div>
        )}
      </Sheet>
    </div>
  );
}

function Fact({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="rounded-[20px] bg-surface p-3 ring-1 ring-line">
      <dt className="flex items-center gap-1.5 text-xs text-ink-soft">
        <span aria-hidden className="text-gold">
          {icon}
        </span>
        {label}
      </dt>
      <dd className="num mt-0.5 text-[15px] font-bold">{value}</dd>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="mb-1 text-base font-bold">{title}</h2>
      <p className="text-[15px]">{children}</p>
    </section>
  );
}

/* ───────── เพิ่มลงแผน ───────── */

export function AddToPlanSheet({ open, onClose, activityId }: { open: boolean; onClose: () => void; activityId: string }) {
  const { plans, upsertPlan, showToast } = useStore();
  const saved = plans.filter((p) => p.savedAt);
  return (
    <Sheet open={open} onClose={onClose} title="เพิ่มลงแผนเที่ยว">
      <div className="space-y-3">
        <Button
          className="w-full"
          onClick={() => {
            session.seedActivityId = activityId;
            onClose();
            go("plan-new");
          }}
        >
          สร้างแผนใหม่จากกิจกรรมนี้
        </Button>
        {saved.length > 0 && <p className="pt-2 text-sm font-bold">หรือเพิ่มในแผนที่บันทึกไว้</p>}
        {saved.map((p) => {
          const already = p.items.some((i) => i.activityId === activityId);
          const tl = computeTimeline(p);
          return (
            <button
              key={p.id}
              type="button"
              disabled={already}
              onClick={() => {
                const items = bestInsert(p, activityId);
                upsertPlan({ ...p, items, savedAt: new Date().toISOString() });
                showToast("เพิ่มลงแผนแล้ว — ตรวจคำเตือนในแผน");
                onClose();
                go(`plan-${p.id}`);
              }}
              className="flex w-full items-center gap-3 rounded-[20px] bg-cream/60 p-3 text-left disabled:opacity-50"
            >
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{p.title}</p>
                <p className="text-xs text-ink-soft">
                  {dateThai(p.input.date)} · {p.items.length} กิจกรรม · {baht(tl.budget.knownMin)}
                </p>
              </div>
              <Badge tone={already ? "outline" : "yellow"}>{already ? "มีอยู่แล้ว" : "เพิ่ม"}</Badge>
            </button>
          );
        })}
      </div>
    </Sheet>
  );
}

/* ───────── บันทึกไว้ ───────── */

export function SavedScreen() {
  const { favorites, ready } = useStore();
  const [addFor, setAddFor] = useState<string | null>(null);
  const items = favorites.map((id) => activityById(id)).filter(Boolean) as Activity[];
  return (
    <div className="space-y-4">
      <ScreenHeader title="บันทึกไว้" subtitle="เก็บในเบราว์เซอร์นี้ อยู่ครบแม้รีเฟรช" />
      {ready && items.length === 0 ? (
        <div className="rounded-[24px] bg-surface p-6 text-center ring-1 ring-line">
          <Heart className="mx-auto text-orange-ink" aria-hidden />
          <p className="mt-2 font-bold">ยังไม่มีกิจกรรมที่บันทึก</p>
          <p className="mt-1 text-sm text-ink-soft">กดหัวใจบนการ์ดกิจกรรมเพื่อเก็บไว้ แล้วเพิ่มเข้าแผนจากหน้านี้ได้</p>
          <Button className="mt-4" onClick={() => go("explore")}>
            ไปสำรวจ
          </Button>
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {items.map((a) => (
            <ActivityCard
              key={a.id}
              a={a}
              extra={
                <Button size="sm" variant="soft" className="mt-2" onClick={() => setAddFor(a.id)}>
                  <CalendarPlus size={15} aria-hidden /> เพิ่มเข้าแผน
                </Button>
              }
            />
          ))}
        </div>
      )}
      {addFor && <AddToPlanSheet open onClose={() => setAddFor(null)} activityId={addFor} />}
    </div>
  );
}
