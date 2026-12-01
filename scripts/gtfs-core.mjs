// แกนกลางของตัวนำเข้า GTFS (JavaScript ล้วน เพื่อให้ทั้งสคริปต์และ unit test เรียกใช้ได้)
// หาว่า "จากจุด A ไปจุด B มีรถสายไหนนั่งต่อเดียวถึง (ไม่ต้องต่อรถ)" จากไฟล์ GTFS แบบคงที่

import { createReadStream, existsSync, readFileSync } from "node:fs";
import { createInterface } from "node:readline";
import path from "node:path";

/** แยกบรรทัด CSV ที่รองรับเครื่องหมายคำพูด */
export function parseCsvLine(line) {
  const out = [];
  let cur = "";
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) {
      if (c === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (c === '"') q = false;
      else cur += c;
    } else if (c === '"') q = true;
    else if (c === ",") {
      out.push(cur);
      cur = "";
    } else cur += c;
  }
  out.push(cur);
  return out;
}

/** อ่านไฟล์ GTFS ทีละแถว (stop_times อาจใหญ่หลายร้อย MB จึงต้องอ่านแบบสตรีม) */
export async function eachRow(file, fn) {
  const rl = createInterface({ input: createReadStream(file, "utf8"), crlfDelay: Infinity });
  let header = null;
  for await (let line of rl) {
    if (!line.trim()) continue;
    if (!header) {
      header = parseCsvLine(line.replace(/^﻿/, "")).map((h) => h.trim());
      continue;
    }
    const cells = parseCsvLine(line);
    const row = {};
    header.forEach((h, i) => (row[h] = (cells[i] ?? "").trim()));
    fn(row);
  }
}

export function haversineM(a, b) {
  const R = 6371000;
  const toR = (d) => (d * Math.PI) / 180;
  const dLat = toR(b.lat - a.lat);
  const dLng = toR(b.lng - a.lng);
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(toR(a.lat)) * Math.cos(toR(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

/** ประเภทรถตามมาตรฐาน GTFS (รวม extended route types ที่ใช้บ่อย) */
export function modeOf(routeType) {
  const t = Number(routeType);
  if (t === 1 || t === 2 || t === 0 || t === 12 || (t >= 100 && t < 200) || (t >= 400 && t < 500) || (t >= 900 && t < 1000)) return "rail";
  if (t === 4 || (t >= 1000 && t < 1300)) return "boat";
  return "bus";
}

const WALK_M_PER_MIN = 75; // เดินช้าแบบนักท่องเที่ยว ~4.5 กม./ชม.

/**
 * @param {string} dir โฟลเดอร์ที่แตกไฟล์ GTFS แล้ว
 * @param {{id:string,name:string,lat:number,lng:number}[]} anchors จุดที่มีพิกัดจริง
 * @param {{radiusM?:number, maxOptions?:number}} opt
 */
export async function buildTransitIndex(dir, anchors, opt = {}) {
  const radiusM = opt.radiusM ?? 600;
  const maxOptions = opt.maxOptions ?? 3;
  const f = (n) => path.join(dir, n);
  for (const n of ["stops.txt", "routes.txt", "trips.txt", "stop_times.txt"]) {
    if (!existsSync(f(n))) throw new Error(`ไม่พบ ${n} ในฟีด GTFS`);
  }

  // 1) ป้ายใกล้แต่ละจุด
  const near = new Map(); // stop_id -> [{anchor, distM}]
  const stopName = new Map();
  await eachRow(f("stops.txt"), (r) => {
    if (r.location_type && r.location_type !== "0") return; // เอาเฉพาะจุดขึ้นลงจริง
    const p = { lat: Number(r.stop_lat), lng: Number(r.stop_lon) };
    if (!Number.isFinite(p.lat) || !Number.isFinite(p.lng)) return;
    for (const a of anchors) {
      const d = haversineM(a, p);
      if (d <= radiusM) {
        stopName.set(r.stop_id, r.stop_name);
        if (!near.has(r.stop_id)) near.set(r.stop_id, []);
        near.get(r.stop_id).push({ anchor: a.id, distM: Math.round(d) });
      }
    }
  });

  const routes = new Map();
  await eachRow(f("routes.txt"), (r) => routes.set(r.route_id, r));
  const agencies = new Map();
  if (existsSync(f("agency.txt"))) await eachRow(f("agency.txt"), (r) => agencies.set(r.agency_id || "", r.agency_name));
  const tripRoute = new Map();
  await eachRow(f("trips.txt"), (r) => tripRoute.set(r.trip_id, { route: r.route_id, headsign: r.trip_headsign || "" }));

  // 2) ไล่ stop_times: เก็บเฉพาะจุดที่อยู่ใกล้ anchor (ประหยัดหน่วยความจำ)
  const tripStops = new Map(); // trip_id -> [{seq, stop}]
  await eachRow(f("stop_times.txt"), (r) => {
    if (!near.has(r.stop_id)) return;
    if (!tripStops.has(r.trip_id)) tripStops.set(r.trip_id, []);
    tripStops.get(r.trip_id).push({ seq: Number(r.stop_sequence), stop: r.stop_id });
  });

  // 3) จับคู่ A -> B ที่ทริปเดียวกันผ่านป้ายใกล้ A ก่อน แล้วค่อยผ่านป้ายใกล้ B
  const best = new Map(); // "A>B" -> Map(routeKey -> option)
  for (const [trip, list] of tripStops) {
    const tr = tripRoute.get(trip);
    if (!tr) continue;
    const route = routes.get(tr.route);
    if (!route) continue;
    list.sort((x, y) => x.seq - y.seq);
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i];
        const b = list[j];
        for (const na of near.get(a.stop)) {
          for (const nb of near.get(b.stop)) {
            if (na.anchor === nb.anchor) continue;
            const key = `${na.anchor}>${nb.anchor}`;
            const walk = Math.ceil(na.distM / WALK_M_PER_MIN) + Math.ceil(nb.distM / WALK_M_PER_MIN);
            const stops = b.seq - a.seq;
            const score = walk * 2 + stops;
            const rk = tr.route;
            if (!best.has(key)) best.set(key, new Map());
            const cur = best.get(key).get(rk);
            if (!cur || score < cur.score) {
              best.get(key).set(rk, {
                score,
                mode: modeOf(route.route_type),
                line: route.route_short_name || route.route_long_name || tr.route,
                lineLong: route.route_long_name || "",
                agency: agencies.get(route.agency_id || "") ?? agencies.get("") ?? "",
                headsign: tr.headsign,
                board: stopName.get(a.stop),
                alight: stopName.get(b.stop),
                walkToBoardMin: Math.ceil(na.distM / WALK_M_PER_MIN),
                walkFromAlightMin: Math.ceil(nb.distM / WALK_M_PER_MIN),
                stops,
              });
            }
          }
        }
      }
    }
  }

  const legs = {};
  for (const [key, m] of best) {
    legs[key] = [...m.values()]
      .sort((x, y) => x.score - y.score)
      .slice(0, maxOptions)
      .map((o) => {
        const rest = { ...o };
        delete rest.score;
        return rest;
      });
  }

  let feed = null;
  if (existsSync(f("feed_info.txt"))) {
    const rows = [];
    await eachRow(f("feed_info.txt"), (r) => rows.push(r));
    const r = rows[0];
    if (r) feed = { publisher: r.feed_publisher_name || "", version: r.feed_version || "", start: r.feed_start_date || "", end: r.feed_end_date || "" };
  }
  return { feed, anchors: anchors.map((a) => a.id), legs };
}

export function readAnchors(file) {
  return JSON.parse(readFileSync(file, "utf8"));
}
