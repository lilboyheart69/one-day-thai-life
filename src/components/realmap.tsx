"use client";
import "maplibre-gl/dist/maplibre-gl.css";
import { useEffect, useRef } from "react";
import { ExternalLink } from "lucide-react";

export type RealPin = { label: string; lat: number; lng: number; approx?: boolean; end?: boolean };
export type RealLeg = { from: [number, number]; to: [number, number]; walk: boolean };

// แผนที่เวกเตอร์ OpenFreeMap (ข้อมูล OSM) ฟรี ไม่ต้องใช้คีย์ คมทุกความละเอียดจอ
const STYLE = "https://tiles.openfreemap.org/styles/liberty";
// เดโมไฟล์เดียว / Claude artifact โหลดจากเว็บอื่นไม่ได้ จึงใช้แพ็กแผนที่ข้างไฟล์ (scripts/build-map-pack.mjs)
const PACK = process.env.NEXT_PUBLIC_MAP_PACK;
type Pack = { style: import("maplibre-gl").StyleSpecification; bbox: [number, number, number, number]; minzoom: number; files: Record<string, string> };
let packReady: Promise<Pack> | undefined;

async function loadPack(ml: typeof import("maplibre-gl")): Promise<Pack> {
  const pack: Pack = await (await fetch(PACK!)).json();
  ml.addProtocol("pack", async (params) => {
    const key = decodeURIComponent(params.url.slice("pack://".length));
    const b64 = pack.files[key];
    // ไทล์หรือฟอนต์ที่อยู่นอกแพ็ก = ว่างเปล่า (แผนที่ยังแสดงส่วนที่มี)
    if (!b64) return { data: params.type === "json" ? {} : new ArrayBuffer(0) };
    let bytes: Uint8Array<ArrayBuffer> = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    if (!key.endsWith(".png")) bytes = new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer());
    return { data: params.type === "json" ? JSON.parse(new TextDecoder().decode(bytes)) : bytes.buffer };
  });
  return pack;
}

/** เส้นโค้งเล็กน้อยระหว่างสองจุด ([lng, lat]) — บอกลำดับ ไม่ได้อ้างว่าเป็นเส้นถนนจริง */
function arc([x1, y1]: [number, number], [x2, y2]: [number, number]) {
  const k = 0.14, cx = (x1 + x2) / 2 - (y2 - y1) * k, cy = (y1 + y2) / 2 + (x2 - x1) * k;
  return Array.from({ length: 17 }, (_, i) => {
    const t = i / 16, u = 1 - t;
    return [u * u * x1 + 2 * u * t * cx + t * t * x2, u * u * y1 + 2 * u * t * cy + t * t * y2];
  });
}

export function RealMap({ pins, legs, gmaps }: { pins: RealPin[]; legs: RealLeg[]; gmaps: string }) {
  const box = useRef<HTMLDivElement>(null);
  const key = JSON.stringify([pins, legs]);
  useEffect(() => {
    let map: import("maplibre-gl").Map | undefined;
    let ro: ResizeObserver | undefined;
    let gone = false;
    import("maplibre-gl").then(async (ml) => {
      const pack = PACK ? await (packReady ??= loadPack(ml)) : undefined;
      if (gone || !box.current) return;
      const bounds = new ml.LngLatBounds();
      pins.forEach((p) => bounds.extend([p.lng, p.lat]));
      map = new ml.Map({
        container: box.current,
        style: pack?.style ?? STYLE,
        ...(pack && { maxBounds: pack.bbox, minZoom: pack.minzoom }),
        bounds,
        attributionControl: { compact: true },
        cooperativeGestures: true,
        locale: {
          "CooperativeGesturesHandler.WindowsHelpText": "กด Ctrl ค้างแล้วเลื่อนเพื่อซูมแผนที่",
          "CooperativeGesturesHandler.MacHelpText": "กด ⌘ ค้างแล้วเลื่อนเพื่อซูมแผนที่",
          "CooperativeGesturesHandler.MobileHelpText": "ใช้สองนิ้วเพื่อเลื่อนแผนที่",
          "NavigationControl.ZoomIn": "ซูมเข้า",
          "NavigationControl.ZoomOut": "ซูมออก",
        },
      });
      map.addControl(new ml.NavigationControl({ showCompass: false }), "bottom-right");
      // แท็บแผนที่อาจซ่อนอยู่ตอนสร้าง (ขนาด 0) — พอกล่องมีขนาดจริงให้ปรับแผนที่และจัดกรอบใหม่
      const fit = { padding: { top: 64, bottom: 64, left: 36, right: 64 }, maxZoom: 16, animate: false };
      ro = new ResizeObserver(() => {
        if (!map || !box.current?.clientWidth) return;
        map.resize();
        map.fitBounds(bounds, fit);
      });
      ro.observe(box.current);
      map.on("load", () => {
        // ปุ่มเครดิตเริ่มแบบย่อ (กด ⓘ เพื่อดู) ไม่ทับคำอธิบายสัญลักษณ์
        box.current?.querySelector(".maplibregl-ctrl-attrib")?.classList.remove("maplibregl-compact-show");
        // โทนแบบแอปแผนที่: ถนนสีขาวขอบเทา พื้นเทาอุ่น ให้เส้นทางของแผนเด่นที่สุด
        for (const l of map!.getStyle().layers) {
          if (l.type === "background") map!.setPaintProperty(l.id, "background-color", "#f3f1ec");
          if (l.type === "line" && "source-layer" in l && l["source-layer"] === "transportation" && !/rail|transit|ferry|path|pier/.test(l.id))
            map!.setPaintProperty(l.id, "line-color", /casing/.test(l.id) ? "#d9d4c7" : "#ffffff");
        }
        map!.addSource("route", {
          type: "geojson",
          data: {
            type: "FeatureCollection",
            features: legs.map((l) => ({ type: "Feature", properties: { walk: l.walk }, geometry: { type: "LineString", coordinates: arc(l.from, l.to) } })),
          },
        });
        const round = { "line-cap": "round", "line-join": "round" } as const;
        map!.addLayer({ id: "route-casing", type: "line", source: "route", layout: round, paint: { "line-color": "#ffffff", "line-width": 8 } });
        map!.addLayer({ id: "route-ride", type: "line", source: "route", filter: ["!", ["get", "walk"]], layout: round, paint: { "line-color": "#1a73e8", "line-width": 4, "line-dasharray": [2, 1.5] } });
        map!.addLayer({ id: "route-walk", type: "line", source: "route", filter: ["get", "walk"], layout: round, paint: { "line-color": "#e87a28", "line-width": 4, "line-dasharray": [0, 2] } });
      });
      // หมุดวาดทีหลังสุด (HTML) จึงอยู่บนเส้นเสมอ; จุดเดียวกัน (เริ่ม = จบ) แสดงหมุดเดียว
      const seen = new Set<string>();
      for (const p of pins) {
        const at = `${p.lat},${p.lng}`;
        if (seen.has(at)) continue;
        seen.add(at);
        const el = document.createElement("div");
        el.className = `grid h-7 w-7 place-items-center rounded-full border-[2.5px] border-white text-xs font-bold text-white shadow-[0_2px_6px_rgba(41,39,30,.4)] ${p.end ? "bg-ink" : "bg-orange"} ${p.approx ? "border-dashed" : ""}`;
        el.textContent = p.label;
        el.setAttribute("aria-hidden", "true");
        new ml.Marker({ element: el }).setLngLat([p.lng, p.lat]).addTo(map);
      }
    });
    return () => {
      gone = true;
      ro?.disconnect();
      map?.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- key คือ pins+legs ทั้งชุด
  }, [key]);

  return (
    <div className="relative overflow-hidden rounded-[24px] bg-[#f3f1ec] ring-1 ring-line">
      <div ref={box} className="h-[320px] w-full" role="img" aria-label={`แผนที่ ${pins.length} จุดในแผน`} />
      <a
        href={gmaps}
        target="_blank"
        rel="noopener noreferrer"
        className="absolute right-2.5 top-2.5 z-10 inline-flex min-h-9 items-center gap-1.5 rounded-full bg-white px-3 text-xs font-semibold text-ink shadow-[0_2px_8px_rgba(41,39,30,.2)] hover:bg-cream"
      >
        <ExternalLink size={13} aria-hidden /> Google Maps
      </a>
      <div className="pointer-events-none absolute bottom-2.5 left-2.5 z-10 flex items-center gap-3 rounded-xl bg-white px-2.5 py-1.5 text-[10px] font-medium text-ink shadow-[0_1px_4px_rgba(41,39,30,.15)]">
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-0 w-4 border-t-[3px] border-dotted border-orange" aria-hidden /> เดิน
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-0 w-4 border-t-[3px] border-dashed border-[#1a73e8]" aria-hidden /> รถ/ขนส่ง
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="grid h-3.5 w-3.5 place-items-center rounded-full bg-ink text-[8px] font-bold text-white" aria-hidden>
            S
          </span>{" "}
          เริ่ม
        </span>
      </div>
    </div>
  );
}
