"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { z } from "zod";
import {
  eventSchema,
  feedbackSchema,
  incidentSchema,
  organizerLeadSchema,
  planSchema,
  type AppEvent,
  type Feedback,
  type Incident,
  type OrganizerLead,
} from "@/lib/schemas";
import { KEYS, load, save } from "@/lib/storage";
import type { Plan } from "@/lib/types";

interface Store {
  ready: boolean;
  storageOk: boolean;
  favorites: string[];
  plans: Plan[];
  events: AppEvent[];
  feedback: Feedback[];
  incidents: Incident[];
  leads: OrganizerLead[];
  toggleFavorite: (id: string) => void;
  upsertPlan: (p: Plan) => void;
  deletePlan: (id: string) => void;
  logEvent: (e: Omit<AppEvent, "at">) => void;
  addFeedback: (f: Feedback) => void;
  addIncident: (i: Incident) => void;
  addLead: (l: OrganizerLead) => void;
  toast: Toast | null;
  showToast: (msg: string, action?: Toast["action"]) => void;
  hideToast: () => void;
}

export interface Toast {
  msg: string;
  action?: { label: string; run: () => void };
}

const Ctx = createContext<Store | null>(null);

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [storageOk, setStorageOk] = useState(true);
  const [favorites, setFavorites] = useState<string[]>([]);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [events, setEvents] = useState<AppEvent[]>([]);
  const [feedback, setFeedback] = useState<Feedback[]>([]);
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [leads, setLeads] = useState<OrganizerLead[]>([]);
  const [toast, setToast] = useState<Toast | null>(null);

  useEffect(() => {
    setFavorites(load(KEYS.favorites, z.array(z.string()), []));
    setPlans(load(KEYS.plans, z.array(planSchema), []) as Plan[]);
    setEvents(load(KEYS.events, z.array(eventSchema), []));
    setFeedback(load(KEYS.feedback, z.array(feedbackSchema), []));
    setIncidents(load(KEYS.incidents, z.array(incidentSchema), []));
    setLeads(load(KEYS.leads, z.array(organizerLeadSchema), []));
    setStorageOk(save("odtl:probe", 1));
    setReady(true);
  }, []);

  const persist = useCallback((key: string, value: unknown) => {
    if (!save(key, value)) setStorageOk(false);
  }, []);

  const showToast = useCallback((msg: string, action?: Toast["action"]) => {
    const t = { msg, action };
    setToast(t);
    // มีปุ่มให้กด ต้องค้างนานพอให้เอื้อมนิ้วถึง
    window.setTimeout(() => setToast((cur) => (cur === t ? null : cur)), action ? 6000 : 2600);
  }, []);

  const value = useMemo<Store>(
    () => ({
      ready,
      storageOk,
      favorites,
      plans,
      events,
      feedback,
      incidents,
      leads,
      toast,
      showToast,
      hideToast: () => setToast(null),
      toggleFavorite: (id) =>
        setFavorites((prev) => {
          const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
          persist(KEYS.favorites, next);
          return next;
        }),
      upsertPlan: (p) =>
        setPlans((prev) => {
          const next = prev.some((x) => x.id === p.id) ? prev.map((x) => (x.id === p.id ? p : x)) : [p, ...prev];
          persist(KEYS.plans, next);
          return next;
        }),
      deletePlan: (id) =>
        setPlans((prev) => {
          const next = prev.filter((x) => x.id !== id);
          persist(KEYS.plans, next);
          return next;
        }),
      logEvent: (e) =>
        setEvents((prev) => {
          const next = [...prev, { ...e, at: new Date().toISOString() }].slice(-300);
          persist(KEYS.events, next);
          return next;
        }),
      addFeedback: (f) =>
        setFeedback((prev) => {
          const next = [...prev, f];
          persist(KEYS.feedback, next);
          return next;
        }),
      addIncident: (i) =>
        setIncidents((prev) => {
          const next = [...prev, i];
          persist(KEYS.incidents, next);
          return next;
        }),
      addLead: (l) =>
        setLeads((prev) => {
          const next = [...prev, l];
          persist(KEYS.leads, next);
          return next;
        }),
    }),
    [ready, storageOk, favorites, plans, events, feedback, incidents, leads, toast, showToast, persist],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore() {
  const s = useContext(Ctx);
  if (!s) throw new Error("useStore must be inside StoreProvider");
  return s;
}

/* ───────── hash router (#home, #explore-craft, #activity-<id>, #plan-<id>) ───────── */

export type Route =
  | { name: "home" }
  | { name: "explore"; category?: string }
  | { name: "activity"; id: string }
  | { name: "planNew"; demo: boolean; step: number }
  | { name: "plans" }
  | { name: "plan"; id: string }
  | { name: "saved" }
  | { name: "organizer" };

export function parseHash(hash: string): Route {
  const h = hash.replace(/^#/, "");
  if (!h || h === "home") return { name: "home" };
  if (h === "explore") return { name: "explore" };
  if (h.startsWith("explore-")) return { name: "explore", category: h.slice(8) };
  if (h.startsWith("activity-")) return { name: "activity", id: h.slice(9) };
  // #plan-new, #plan-new/2, #plan-demo/3 — ขั้นตอนอยู่ใน URL ให้ปุ่มย้อนกลับของเครื่องถอยทีละขั้น
  const wiz = /^plan-(new|demo)(?:\/([123]))?$/.exec(h);
  if (wiz) return { name: "planNew", demo: wiz[1] === "demo", step: Number(wiz[2] ?? 1) };
  if (h === "plans") return { name: "plans" };
  if (h.startsWith("plan-")) return { name: "plan", id: h.slice(5) };
  if (h === "saved") return { name: "saved" };
  if (h === "organizer") return { name: "organizer" };
  return { name: "home" };
}

/** เครื่องมือจำลองสถานการณ์ (ผู้จัดยกเลิก ร้านยืนยัน ฯลฯ) เปิดเฉพาะเมื่อ URL มี ?demo — หน้าจอที่ใช้ไม่ถูก render ฝั่ง server จึงไม่ชน hydration */
export const demoTools = () => typeof window !== "undefined" && new URLSearchParams(window.location.search).has("demo");

export function go(hash: string) {
  if (typeof window === "undefined") return;
  if (window.location.hash === `#${hash}`) window.dispatchEvent(new HashChangeEvent("hashchange"));
  else window.location.hash = hash;
}

export function useRoute(): Route {
  const [route, setRoute] = useState<Route>({ name: "home" });
  useEffect(() => {
    const on = () => {
      setRoute(parseHash(window.location.hash));
      window.scrollTo({ top: 0 });
    };
    on();
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  return route;
}
