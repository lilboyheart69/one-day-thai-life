import { z } from "zod";

/** อ่าน/เขียน localStorage อย่างปลอดภัย — ข้อมูลอยู่ในเครื่องผู้ใช้เท่านั้น */
export const KEYS = {
  favorites: "odtl:favorites:v1",
  plans: "odtl:plans:v1",
  events: "odtl:events:v1",
  feedback: "odtl:feedback:v1",
  incidents: "odtl:incidents:v1",
  leads: "odtl:organizerLeads:v1",
  draft: "odtl:draft:v1",
} as const;

export function load<T>(key: string, schema: z.ZodType<T>, fallback: T): T {
  try {
    if (typeof window === "undefined") return fallback;
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = schema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : fallback;
  } catch {
    return fallback;
  }
}

export function save(key: string, value: unknown): boolean {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}
