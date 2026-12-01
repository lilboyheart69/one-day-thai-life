"use client";

import { Bike, ExternalLink, ShieldAlert } from "lucide-react";
import { projectStops, routeLegs, routeMapUrl, routeSummary } from "@/lib/route";
import type { RideRoute } from "@/lib/types";

const W = 340;
const H = 300;

export function RouteMap({ route }: { route: RideRoute }) {
  const pts = projectStops(route, W, H);
  const legs = routeLegs(route);
  const sum = routeSummary(route);
  const path = pts.map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
  // แม่น้ำเจ้าพระยาอยู่ทางตะวันตกของเส้นทาง — วาดเป็นแถบโค้งเชิงสัญลักษณ์
  const riverX = Math.min(...pts.map((p) => p.x)) - 14;
  return (
    <section aria-labelledby="route-title" className="space-y-3">
      <div className="flex items-end justify-between gap-2">
        <h2 id="route-title" className="flex items-center gap-1.5 text-base font-bold">
          <Bike size={18} className="text-orange-ink" aria-hidden /> {route.title}
        </h2>
        <p className="num text-right text-xs text-ink-soft">
          ~{sum.km} กม. · ปั่น ~{sum.rideMin} นาที
          <br />
          (ไม่รวมเวลาแวะ · ค่าประมาณ)
        </p>
      </div>

      <figure className="rounded-[24px] bg-[#1f2a33] p-2">
        <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={`แผนผังเส้นทาง ${route.stops.map((s, i) => `${i + 1} ${s.name}`).join(" ถึง ")}`}>
          <path d={`M${riverX + 6},0 C${riverX - 18},${H * 0.35} ${riverX + 20},${H * 0.6} ${riverX - 4},${H}`} stroke="#2e4b5e" strokeWidth="26" fill="none" strokeLinecap="round" />
          <text x={Math.max(6, riverX - 26)} y={H - 10} fill="#7fa3b8" fontSize="10">
            เจ้าพระยา
          </text>
          <path d={path} stroke="#f6cd62" strokeOpacity="0.25" strokeWidth="10" fill="none" strokeLinejoin="round" strokeLinecap="round" />
          <path d={path} stroke="#f6cd62" strokeWidth="3" strokeDasharray="7 5" fill="none" strokeLinejoin="round" strokeLinecap="round" />
          {pts.map((p, i) => {
            // ชื่อไปทางขวาเป็นค่าเริ่มต้น ถ้ามีจุดอื่นอยู่ชิดทางขวา (เช่น ท่าเตียน–วัดโพธิ์) ให้ย้ายไปซ้าย
            const crowdedRight = pts.some((q, j) => j !== i && q.x > p.x && q.x - p.x < 40 && Math.abs(q.y - p.y) < 18);
            const right = p.x < W * 0.62 && !crowdedRight;
            return (
              <g key={i}>
                <circle cx={p.x} cy={p.y} r="11" fill={i === 0 || i === pts.length - 1 ? "#e87a28" : "#f6cd62"} stroke="#1f2a33" strokeWidth="2" />
                <text x={p.x} y={p.y + 4} textAnchor="middle" fontSize="11" fontWeight="700" fill="#29271e">
                  {i + 1}
                </text>
                <text x={right ? p.x + 15 : p.x - 15} y={p.y + 4} textAnchor={right ? "start" : "end"} fontSize="11" fill="#fffcf7" stroke="#1f2a33" strokeWidth="3" paintOrder="stroke">
                  {route.stops[i].name}
                </text>
              </g>
            );
          })}
        </svg>
        <figcaption className="px-2 pb-1 text-[11px] text-[#c9d6de]">แผนผังตามตำแหน่งโดยประมาณ ไม่ใช่แผนที่จริง · ใช้ดูลำดับและทิศทาง</figcaption>
      </figure>

      <ol className="space-y-0">
        {route.stops.map((s, i) => (
          <li key={s.name} className="grid grid-cols-[32px_1fr] gap-2">
            <div className="flex flex-col items-center">
              <span className={`num flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold ${i === 0 || i === route.stops.length - 1 ? "bg-orange" : "bg-yellow"}`}>{i + 1}</span>
              {i < route.stops.length - 1 && <span className="w-0 flex-1 border-l-2 border-dashed border-gold" aria-hidden />}
            </div>
            <div className="pb-3">
              <p className="font-semibold">{s.name}</p>
              {s.note && <p className="text-sm text-ink-soft">{s.note}</p>}
              {i < legs.length && (
                <p className="num mt-1 text-xs text-olive">
                  ↓ ปั่นต่อ ~{legs[i].km.toFixed(1)} กม. · ~{legs[i].min} นาที
                </p>
              )}
            </div>
          </li>
        ))}
      </ol>

      <a href={routeMapUrl(route)} target="_blank" rel="noreferrer" className="flex min-h-11 items-center justify-center gap-1.5 rounded-full bg-olive px-4 text-sm font-semibold text-white">
        เปิดเส้นทาง 7 จุดใน Google Maps <ExternalLink size={14} aria-hidden />
      </a>
      <p className="text-xs text-ink-soft">ถ้าแผนที่ไม่มีโหมดจักรยานในพื้นที่ จะแสดงเส้นทางแบบอื่นแทน — ใช้ดูแนวทาง ไม่ใช่เส้นทางบังคับ</p>

      <div className="rounded-[20px] bg-cream/70 p-4 text-sm">
        <p className="flex items-center gap-1.5 font-bold">
          <ShieldAlert size={16} className="text-orange-ink" aria-hidden /> ปั่นกลางคืนให้ปลอดภัย
        </p>
        <ul className="mt-1 list-disc space-y-1 pl-5">
          {route.safety.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
      </div>
      <p className="text-xs text-ink-soft">
        ลำดับจุดจาก{" "}
        {route.source.url ? (
          <a href={route.source.url} target="_blank" rel="noreferrer" className="underline">
            {route.source.label}
          </a>
        ) : (
          route.source.label
        )}{" "}
        · ระยะทางและเวลาคำนวณเอง (ค่าประมาณ)
      </p>
    </section>
  );
}
