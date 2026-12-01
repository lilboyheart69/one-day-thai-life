import { LotusScene } from "./lotus-art";
import { MalaiScene } from "./malai-art";
import { NightRideScene } from "./nightride-art";
import type { Activity, CategoryId } from "@/lib/types";

/** ภาพประกอบเมืองกรุงเทพฯ: ตึกแถว ร้านตลาด และรถตุ๊กตุ๊ก (SVG ฝังในหน้า) */
export function CityScene({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 320 170" className={className} role="img" aria-label="ภาพประกอบตึกแถว ร้านตลาด และรถตุ๊กตุ๊กในกรุงเทพฯ">
      <circle cx="262" cy="34" r="20" fill="#fff6dc" />
      {/* ยอดวัดไกล ๆ */}
      <path d="M52 92 L60 40 L68 92 Z" fill="#e9b94a" />
      <path d="M40 92 L60 62 L80 92 Z" fill="#e9b94a" />
      <rect x="44" y="88" width="32" height="10" fill="#d9a83c" />
      {/* ตึกแถว */}
      <g>
        <rect x="88" y="56" width="58" height="80" rx="3" fill="#f5e2c5" />
        <rect x="146" y="46" width="54" height="90" rx="3" fill="#e87a28" />
        <rect x="200" y="62" width="56" height="74" rx="3" fill="#a69056" />
        {[0, 1, 2].map((r) =>
          [0, 1].map((c) => (
            <rect key={`a${r}${c}`} x={96 + c * 24} y={64 + r * 20} width="16" height="12" rx="2" fill="#fffcf7" opacity=".9" />
          )),
        )}
        {[0, 1, 2, 3].map((r) =>
          [0, 1].map((c) => (
            <rect key={`b${r}${c}`} x={154 + c * 22} y={54 + r * 18} width="14" height="11" rx="2" fill="#fbd9b8" />
          )),
        )}
        {[0, 1, 2].map((r) =>
          [0, 1].map((c) => (
            <rect key={`c${r}${c}`} x={208 + c * 24} y={70 + r * 18} width="16" height="11" rx="2" fill="#efe4c6" />
          )),
        )}
        <rect x="160" y="34" width="26" height="14" rx="3" fill="#5b5427" />
        <text x="173" y="44.5" fontSize="8" textAnchor="middle" fill="#f6cd62" fontFamily="DM Sans" fontWeight="700">
          BKK
        </text>
      </g>
      {/* กันสาดร้านตลาด */}
      <g>
        <rect x="88" y="112" width="58" height="24" fill="#fffcf7" />
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <path key={i} d={`M${88 + i * 9.7} 104 h9.7 v8 a4.85 4.85 0 0 1 -9.7 0z`} fill={i % 2 ? "#fffcf7" : "#e87a28"} />
        ))}
        <circle cx="102" cy="126" r="5" fill="#e87a28" />
        <circle cx="114" cy="127" r="5" fill="#a69056" />
        <circle cx="126" cy="126" r="5" fill="#f6cd62" stroke="#a69056" />
      </g>
      {/* ถนน */}
      <rect x="0" y="136" width="320" height="34" rx="0" fill="#5b5427" opacity=".12" />
      <path d="M10 156 h40 M80 156 h40 M150 156 h40 M220 156 h40 M290 156 h20" stroke="#fffcf7" strokeWidth="3" strokeLinecap="round" />
      {/* รถตุ๊กตุ๊ก */}
      <g transform="translate(196 104)">
        <path d="M6 30 Q8 8 30 6 H78 Q84 6 84 12 V34 H6 Z" fill="#5b5427" />
        <path d="M12 30 Q14 14 30 12 H52 V30 Z" fill="#fffcf7" opacity=".85" />
        <rect x="56" y="12" width="22" height="18" rx="3" fill="#fffcf7" opacity=".85" />
        <path d="M0 34 H96 V44 Q96 48 92 48 H4 Q0 48 0 44 Z" fill="#e87a28" />
        <rect x="84" y="20" width="14" height="16" rx="3" fill="#e87a28" />
        <circle cx="18" cy="50" r="8" fill="#29271e" />
        <circle cx="18" cy="50" r="3" fill="#f6cd62" />
        <circle cx="82" cy="50" r="8" fill="#29271e" />
        <circle cx="82" cy="50" r="3" fill="#f6cd62" />
        <circle cx="96" cy="38" r="3" fill="#f6cd62" />
      </g>
    </svg>
  );
}

const ART: Record<CategoryId, React.ReactNode> = {
  food: (
    <>
      <path d="M14 34 h36 a18 18 0 0 1 -36 0z" fill="#e87a28" />
      <path d="M18 34 h28" stroke="#5b5427" strokeWidth="3" strokeLinecap="round" />
      <path d="M26 26 q-3 -5 0 -9 M33 26 q-3 -5 0 -9 M40 26 q-3 -5 0 -9" stroke="#a69056" strokeWidth="2.4" fill="none" strokeLinecap="round" />
      <path d="M44 16 L54 30" stroke="#5b5427" strokeWidth="2.4" strokeLinecap="round" />
    </>
  ),
  craft: (
    <>
      <rect x="18" y="16" width="20" height="30" rx="4" fill="#a69056" />
      <rect x="16" y="14" width="24" height="5" rx="2" fill="#5b5427" />
      <rect x="16" y="43" width="24" height="5" rx="2" fill="#5b5427" />
      {[22, 26, 30, 34, 38].map((y) => (
        <path key={y} d={`M20 ${y} h16`} stroke="#e87a28" strokeWidth="2.4" />
      ))}
      <path d="M44 12 L50 50" stroke="#29271e" strokeWidth="2" strokeLinecap="round" />
      <path d="M38 30 q8 4 10 -4" stroke="#e87a28" strokeWidth="2" fill="none" />
    </>
  ),
  art: (
    <>
      <path d="M32 12 C14 12 10 28 14 38 C18 48 30 44 30 50 C30 56 50 54 54 38 C58 22 48 12 32 12 Z" fill="#f5e2c5" stroke="#a69056" strokeWidth="2" />
      <circle cx="24" cy="24" r="4" fill="#e87a28" />
      <circle cx="36" cy="20" r="4" fill="#5b5427" />
      <circle cx="46" cy="28" r="4" fill="#f6cd62" stroke="#a69056" />
      <circle cx="44" cy="40" r="4" fill="#a69056" />
    </>
  ),
  culture: (
    <>
      <path d="M32 8 L36 20 H28 Z" fill="#e87a28" />
      <path d="M14 34 L32 18 L50 34 Z" fill="#e87a28" />
      <path d="M10 36 L32 24 L54 36" stroke="#5b5427" strokeWidth="3" fill="none" strokeLinejoin="round" />
      <rect x="18" y="34" width="28" height="18" fill="#f5e2c5" />
      <rect x="28" y="40" width="8" height="12" rx="4" fill="#5b5427" />
    </>
  ),
  community: (
    <>
      <rect x="12" y="30" width="40" height="20" rx="2" fill="#f5e2c5" />
      {[0, 1, 2, 3].map((i) => (
        <path key={i} d={`M${12 + i * 10} 20 h10 v8 a5 5 0 0 1 -10 0z`} fill={i % 2 ? "#fffcf7" : "#e87a28"} />
      ))}
      <circle cx="22" cy="42" r="4" fill="#a69056" />
      <circle cx="32" cy="42" r="4" fill="#e87a28" />
      <circle cx="42" cy="42" r="4" fill="#5b5427" />
    </>
  ),
  history: (
    <>
      <path d="M10 22 L32 10 L54 22 Z" fill="#a69056" />
      {[16, 26, 36, 46].map((x) => (
        <rect key={x} x={x - 2} y="24" width="6" height="22" rx="1" fill="#f5e2c5" stroke="#a69056" />
      ))}
      <rect x="10" y="46" width="44" height="6" rx="2" fill="#5b5427" />
    </>
  ),
  cafe: (
    <>
      <path d="M14 26 h30 v12 a12 12 0 0 1 -12 12 h-6 a12 12 0 0 1 -12 -12z" fill="#e87a28" />
      <path d="M44 30 h4 a6 6 0 0 1 0 12 h-5" stroke="#e87a28" strokeWidth="3" fill="none" />
      <path d="M22 20 q-3 -4 0 -8 M30 20 q-3 -4 0 -8 M38 20 q-3 -4 0 -8" stroke="#a69056" strokeWidth="2.2" fill="none" strokeLinecap="round" />
      <rect x="10" y="50" width="42" height="4" rx="2" fill="#5b5427" />
    </>
  ),
};

export function CategoryArt({ cat, size = 56, bg = "#fff6dc" }: { cat: CategoryId; size?: number; bg?: string }) {
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} aria-hidden="true">
      <circle cx="32" cy="32" r="31" fill={bg} />
      {ART[cat]}
    </svg>
  );
}

const GALLERY_CAT: Record<Activity["gallery"][number], CategoryId> = {
  workshop: "craft",
  food: "food",
  cafe: "cafe",
  temple: "culture",
  market: "community",
  river: "community",
  museum: "history",
  art: "art",
  nightride: "history",
  lotus: "culture",
  malai: "culture",
};
const GALLERY_BG = ["#f6cd62", "#f5e2c5", "#fbd9b8", "#efe4c6"];

type SceneKind = "nightride" | "lotus" | "malai";
/** ภาพประกอบฉากที่วาดเฉพาะกิจกรรม */
export const SCENES: Record<SceneKind, (p: { className?: string; title?: string }) => React.ReactElement> = {
  nightride: NightRideScene,
  lotus: LotusScene,
  malai: MalaiScene,
};
export const sceneOf = (gallery: Activity["gallery"]) => gallery.find((g): g is SceneKind => g in SCENES);

/** แกลเลอรีภาพประกอบ (ยังไม่มีภาพถ่ายที่ได้รับอนุญาต) */
export function GalleryTile({ kind, i = 0, label }: { kind: Activity["gallery"][number]; i?: number; label: string }) {
  const Scene = SCENES[kind as SceneKind];
  if (Scene)
    return (
      <div className="aspect-[4/3] w-full overflow-hidden rounded-[20px]">
        <Scene className="h-full w-full" title={label} />
      </div>
    );
  return (
    <div
      className="flex aspect-[4/3] w-full items-center justify-center rounded-[20px]"
      style={{ background: GALLERY_BG[i % GALLERY_BG.length] }}
      role="img"
      aria-label={label}
    >
      <CategoryArt cat={GALLERY_CAT[kind]} size={96} bg="rgba(255,255,255,.55)" />
    </div>
  );
}

export const primaryCategory = (a: Activity): CategoryId => a.categories[0];
