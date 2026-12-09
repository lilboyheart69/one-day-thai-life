import { EN } from "./en";
import type { Locale } from "./types";

// shortcut: translates the rendered page (text nodes + a few attributes) from a Thai→English table
// instead of threading t() through every component; move to per-component keys if the copy keeps growing.

const KEY = "odtl-lang";
// Thai letters only: ฿ (U+0E3F) sits in the same block but needs no translating
const TH = /[ก-ฺเ-๛]/;
const norm = (s: string) => s.replace(/\s+/g, " ").trim();

export function getLocale(): Locale {
  try {
    const q = new URLSearchParams(location.search).get("lang");
    if (q === "en" || q === "th") localStorage.setItem(KEY, q);
    return localStorage.getItem(KEY) === "en" ? "en" : "th";
  } catch {
    return "th";
  }
}

export function setLocale(l: Locale) {
  try {
    localStorage.setItem(KEY, l);
  } catch {}
  const u = new URL(location.href);
  u.searchParams.set("lang", l);
  location.replace(u.toString());
}

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// keys with {} become patterns; the most specific (longest literal text) wins
const RULES = Object.keys(EN)
  .filter((k) => k.includes("{}"))
  .sort((a, b) => b.replace(/\{\}/g, "").length - a.replace(/\{\}/g, "").length)
  .map((k) => [new RegExp("^" + k.split("{}").map(esc).join("(.+?)") + "$"), EN[k]] as const);
const FRAGS = Object.keys(EN)
  .filter((k) => !k.includes("{}") && k.length >= 3 && TH.test(k))
  .sort((a, b) => b.length - a.length);

const MONTHS = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];
const MONTHS_EN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAYS: Record<string, string> = { "อา": "Sun", "จ": "Mon", "อ": "Tue", "พ": "Wed", "พฤ": "Thu", "ศ": "Fri", "ส": "Sat" };
const DATE = new RegExp(`(?:(\\d{1,2}) )?(${MONTHS.map(esc).join("|")})(?: (25\\d\\d))?`, "g");

function dates(s: string) {
  return s
    .replace(DATE, (_, d, m, y) => `${d ? d + " " : ""}${MONTHS_EN[MONTHS.indexOf(m)]}${y ? ` ${Number(y) - 543}` : ""}`)
    .replace(/(^|[\s·(,])(อา|พฤ|จ|อ|พ|ศ|ส)\.(?=\s|$|,|\))/g, (_, p, d) => p + DAYS[d]);
}

const cache = new Map<string, string>();
// text we produced; seeing it again must not trigger another pass (would loop with the observer)
const done = new Set<string>();

export function tr(s: string): string {
  const k = norm(s);
  if (!TH.test(k) || done.has(k)) return s;
  let out = cache.get(k);
  if (out === undefined) {
    out = EN[k];
    if (out === undefined) {
      for (const [re, en] of RULES) {
        const m = k.match(re);
        if (!m) continue;
        const parts = m.slice(1).map(tr);
        // a lazy split can cut a name in half; try the next pattern if any piece stayed Thai
        if (parts.some((x) => TH.test(x))) continue;
        let i = 0;
        out = en.replace(/\{\}/g, () => parts[i++]);
        break;
      }
    }
    if (out === undefined && k.endsWith("…")) {
      // names the UI cut short before we see them
      const head = k.slice(0, -1);
      const full = Object.keys(EN).find((x) => x.startsWith(head));
      if (full) out = EN[full];
    }
    if (out === undefined && k.includes(" · ")) {
      const parts = k.split(" · ").map(tr);
      if (!parts.some((x) => TH.test(x))) out = parts.join(" · ");
    }
    if (out === undefined) {
      let r = dates(k);
      for (const f of FRAGS) if (r.includes(f)) r = r.split(f).join(` ${EN[f]} `);
      out = r.replace(/\s+/g, " ").replace(/\s([,.):!?])/g, "$1").replace(/\(\s/g, "(").trim();
    }
    cache.set(k, out);
    done.add(out);
  }
  const lead = s.match(/^\s*/)![0];
  const trail = s.match(/\s*$/)![0];
  return lead + out + trail;
}

const ATTRS = ["placeholder", "aria-label", "title", "alt"];

function walk(root: Node) {
  if (root.nodeType === Node.TEXT_NODE) {
    const v = root.nodeValue ?? "";
    if (TH.test(v)) {
      const t = tr(v);
      if (t !== v) root.nodeValue = t;
    }
    return;
  }
  if (!(root instanceof Element)) return;
  if (root.closest("[data-no-translate]")) return;
  for (const a of ATTRS) {
    const v = root.getAttribute(a);
    if (v && TH.test(v)) {
      const t = tr(v);
      if (t !== v) root.setAttribute(a, t);
    }
  }
  // the sentence box feeds the Thai parser, so its text stays Thai
  if (root.tagName === "TEXTAREA") return;
  for (const c of Array.from(root.childNodes)) walk(c);
}

/** Translate the page now and keep translating whatever React renders next. */
export function startEnglish() {
  document.documentElement.lang = "en";
  document.title = "ONE DAY THAI LIFE — Discover Your Thailand, Designed Around You";
  walk(document.body);
  new MutationObserver((ms) => {
    for (const m of ms) {
      if (m.type === "childList") m.addedNodes.forEach(walk);
      else walk(m.target);
    }
  }).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
}
