// แปลงข้อมูลสถานที่จาก TAT Data API (ททท.) ให้เป็นกิจกรรมในแอป — โค้ดล้วน ไม่เรียกเครือข่าย
// ใช้ได้ทั้งในสคริปต์นำเข้าและ unit test

/** เขตที่แอปรองรับ → ย่าน (คลัสเตอร์) */
export const DISTRICT_CLUSTER = {
  ปทุมวัน: "siam",
  ราชเทวี: "siam",
  พระนคร: "oldtown",
  ป้อมปราบศัตรูพ่าย: "oldtown",
  สัมพันธวงศ์: "riverside",
  บางรัก: "riverside",
  คลองสาน: "riverside",
};

const SKIP_NAME = /(โรงแรม|โฮสเทล|hotel|hostel|resort|รีสอร์ท|อพาร์ท|คอนโด|โรงพยาบาล|คลินิก|สถานีบริการน้ำมัน|ธนาคาร)/i;
const SKIP_CATEGORY = /(ที่พัก|accommodation|hotel)/i;

/** กติกาจัดหมวดจากชื่อ/แท็ก/หมวดของ ททท. — เรียงจากเฉพาะเจาะจงไปทั่วไป */
const KIND_RULES = [
  { re: /(พิพิธภัณฑ์|museum)/i, cats: ["history"], indoor: "indoor", min: 75, gallery: ["museum"] },
  { re: /(หอศิลป์|แกลเลอรี|แกลอรี่|gallery|art\s?space|อาร์ต)/i, cats: ["art"], indoor: "indoor", min: 60, gallery: ["art"] },
  { re: /(พระราชวัง|วัง)/, cats: ["history", "culture"], indoor: "mixed", min: 90, gallery: ["temple"] },
  { re: /(วัด|ศาลเจ้า|โบสถ์|มัสยิด|temple|shrine)/i, cats: ["culture", "history"], indoor: "mixed", min: 60, gallery: ["temple"] },
  { re: /(ตลาด|market)/i, cats: ["community"], indoor: "outdoor", min: 45, gallery: ["market"] },
  { re: /(คาเฟ่|กาแฟ|cafe|coffee)/i, cats: ["cafe"], indoor: "indoor", min: 45, gallery: ["cafe"] },
  { re: /(ร้านอาหาร|อาหาร|restaurant|ภัตตาคาร)/i, cats: ["food"], indoor: "indoor", min: 60, gallery: ["food"], meal: true },
  { re: /(ชุมชน|community)/i, cats: ["community"], indoor: "outdoor", min: 60, gallery: ["market"] },
  { re: /(ท่าเรือ|ริมน้ำ|แม่น้ำ|river|pier)/i, cats: ["culture"], indoor: "outdoor", min: 45, gallery: ["river"] },
];
const DEFAULT_KIND = { cats: ["culture"], indoor: "mixed", min: 60, gallery: ["temple"] };

const str = (v) => (typeof v === "string" ? v.trim() : v && typeof v === "object" ? (v.name ?? v.th ?? "").toString().trim() : "");

export function haversineM(a, b) {
  const R = 6371000;
  const r = (d) => (d * Math.PI) / 180;
  const s = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lng - a.lng) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

/** หาสมการแปลงพิกัดจริง → จุดบนแผนผัง จากสถานีที่รู้ทั้งพิกัดและตำแหน่งบนแผนผัง (least squares) */
export function fitAffine(pairs) {
  const solve = (key) => {
    // [Σll Σlb Σl; Σlb Σbb Σb; Σl Σb n] · [a b c] = [Σl·v Σb·v Σv]
    let sll = 0, slb = 0, sl = 0, sbb = 0, sb = 0, n = 0, slv = 0, sbv = 0, sv = 0;
    for (const p of pairs) {
      const l = p.lng, b = p.lat, v = p[key];
      sll += l * l; slb += l * b; sl += l; sbb += b * b; sb += b; n += 1;
      slv += l * v; sbv += b * v; sv += v;
    }
    const M = [[sll, slb, sl], [slb, sbb, sb], [sl, sb, n]];
    const y = [slv, sbv, sv];
    return gauss(M, y);
  };
  const ax = solve("x");
  const ay = solve("y");
  return (lat, lng) => ({
    x: clamp(ax[0] * lng + ax[1] * lat + ax[2], 2, 98),
    y: clamp(ay[0] * lng + ay[1] * lat + ay[2], 2, 98),
  });
}

function gauss(A, b) {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = M[r][c] / M[c][c];
      for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
    }
  }
  return M.map((row, i) => row[n] / row[i]);
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.round(v * 10) / 10));

/** ดึงรายการสถานที่จากคำตอบ API ไม่ว่าจะห่อด้วย data/result/items หรือเป็นอาร์เรย์ตรง ๆ */
export function extractPlaces(json) {
  if (Array.isArray(json)) return json;
  for (const k of ["data", "result", "results", "items", "places"]) {
    if (Array.isArray(json?.[k])) return json[k];
    if (Array.isArray(json?.[k]?.data)) return json[k].data;
  }
  return [];
}

/**
 * @param {object[]} raw รายการสถานที่จาก ททท.
 * @param {{ stations: {id:string,name:string,lat:number,lng:number,x:number,y:number}[], existingNames?: string[], today: string, perCluster?: number, maxStationM?: number }} opt
 */
export function transformTat(raw, opt) {
  const perCluster = opt.perCluster ?? 12;
  const maxStationM = opt.maxStationM ?? 2500;
  if (!opt.stations?.length) throw new Error("ต้องมีสถานีอ้างอิงอย่างน้อย 1 แห่ง");
  const toXY = fitAffine(opt.stations);
  const existing = (opt.existingNames ?? []).map(norm);
  const skipped = [];
  const picked = [];
  const seen = new Set();

  for (const p of raw) {
    const id = String(p.placeId ?? p.id ?? "");
    const name = str(p.name);
    const lat = Number(p.latitude ?? p.lat ?? p.location?.latitude);
    const lng = Number(p.longitude ?? p.lng ?? p.location?.longitude);
    const loc = p.location ?? {};
    const province = str(loc.province);
    const district = str(loc.district).replace(/^เขต/, "");
    const catName = str(p.category);
    const why = (r) => skipped.push({ id, name, reason: r });

    if (!id || !name) { why("ไม่มีรหัสหรือชื่อ"); continue; }
    if (seen.has(id)) { why("ซ้ำ"); continue; }
    seen.add(id);
    if (p.status && p.status !== "approved") { why(`สถานะ ${p.status}`); continue; }
    if (province && !/กรุงเทพ/.test(province)) { why("ไม่ใช่กรุงเทพฯ"); continue; }
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) { why("ไม่มีพิกัด"); continue; }
    if (SKIP_CATEGORY.test(catName) || SKIP_NAME.test(name)) { why("ประเภทที่ไม่ใช่กิจกรรมท่องเที่ยว"); continue; }
    const cluster = DISTRICT_CLUSTER[district];
    if (!cluster) { why(`เขต${district || "?"} อยู่นอกย่านที่แอปรองรับ`); continue; }
    if (existing.some((e) => e && (norm(name).includes(e) || e.includes(norm(name))))) { why("มีในแอปแล้ว"); continue; }

    const nearest = opt.stations
      .map((s) => ({ s, d: haversineM({ lat, lng }, s) }))
      .sort((a, b) => a.d - b.d)[0];
    if (nearest.d > maxStationM) { why(`ห่างสถานีในระบบ ${Math.round(nearest.d)} ม.`); continue; }

    const tags = (Array.isArray(p.tags) ? p.tags : []).map(str).join(" ");
    const hay = `${name} ${catName} ${tags}`;
    const kind = KIND_RULES.find((k) => k.re.test(hay)) ?? DEFAULT_KIND;
    const walkMin = Math.max(1, Math.round((nearest.d * 1.3) / 75));
    const intro = str(p.introduction ?? p.sha?.detail ?? "");
    const addressParts = [str(loc.address), str(loc.subDistrict) && `แขวง${str(loc.subDistrict).replace(/^แขวง/, "")}`, `เขต${district}`, "กรุงเทพมหานคร", str(loc.postcode)].filter(Boolean);
    const { x, y } = toXY(lat, lng);

    picked.push({
      score: Number(p.viewer ?? 0),
      node: { id: `n-tat-${id}`, name: { th: name }, x, y, cluster },
      activity: {
        id: `tat-${id}`,
        name: { th: name },
        categories: kind.cats,
        cluster,
        district,
        area: { th: `เขต${district}` },
        address: { th: addressParts.join(" ") },
        coords: { lat, lng },
        node: `n-tat-${id}`,
        access: { station: nearest.s.name, note: `เดินประมาณ ${walkMin} นาที (ค่าประมาณจากระยะทาง)`, source: "คำนวณจากพิกัด ททท." },
        durationMin: kind.min,
        durationEstimated: true,
        hoursEstimated: true,
        schedule: { type: "open", open: 9 * 60, close: 17 * 60, days: [0, 1, 2, 3, 4, 5, 6] },
        price: { kind: "ask" },
        groupMin: 1,
        groupMax: 20,
        groupUnknown: true,
        indoor: kind.indoor,
        tags: kind.meal ? ["meal"] : [],
        reliability: "public",
        organizerStatus: "example",
        slotStatus: "unconfirmed",
        organizer: { th: name },
        description: { th: intro ? trimText(intro, 220) : `สถานที่ท่องเที่ยวในเขต${district} จากฐานข้อมูล ททท.` },
        conditions: { th: "เวลาเปิด ราคา และระยะเวลาที่ใช้ในแผนเป็นค่าประมาณ — ข้อมูลจาก ททท. ไม่ได้ระบุ ควรตรวจกับสถานที่ก่อนไป" },
        meetingPoint: { th: `หน้าทางเข้า ${name}` },
        policy: null,
        source: { label: "TAT Data API (การท่องเที่ยวแห่งประเทศไทย)", url: "https://tatdataapi.io" },
        checkedAt: opt.today,
        tatUpdatedAt: str(p.updatedAt) || null,
        contact: { th: "ดูช่องทางติดต่อจากสถานที่โดยตรง" },
        bookingUrl: null,
        gallery: kind.gallery,
      },
    });
  }

  // เลือกสถานที่ยอดนิยม (ยอดเข้าชมใน ททท.) ต่อย่าน ไม่ให้ย่านใดล้น
  const out = { activities: [], nodes: [], skipped };
  for (const c of ["siam", "oldtown", "riverside"]) {
    picked
      .filter((p) => p.activity.cluster === c)
      .sort((a, b) => b.score - a.score)
      .slice(0, perCluster)
      .forEach((p) => {
        out.activities.push(p.activity);
        out.nodes.push(p.node);
      });
  }
  for (const p of picked) if (!out.activities.includes(p.activity)) skipped.push({ id: p.activity.id, name: p.activity.name.th, reason: "เกินจำนวนต่อย่าน" });
  return out;
}

function norm(s) {
  return String(s ?? "").replace(/(พิพิธภัณฑ์|วัด|ตลาด|ร้าน|\s|\(|\)|-)/g, "").toLowerCase();
}

function trimText(s, n) {
  const t = s.replace(/\s+/g, " ").trim();
  return t.length > n ? `${t.slice(0, n - 1)}…` : t;
}
