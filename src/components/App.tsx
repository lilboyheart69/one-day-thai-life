"use client";

import { Bookmark, CalendarDays, Compass, Home } from "lucide-react";
import { ActivityDetail, ExploreScreen, HomeScreen, SavedScreen } from "./browse";
import { OrganizerScreen } from "./organizer";
import { PlanScreen, PlansScreen } from "./plan";
import { StoreProvider, useRoute, useStore, type Route } from "./store";
import { Wizard } from "./wizard";
import { useEffect } from "react";
import { getLocale, startEnglish } from "@/lib/i18n";

const TABS = [
  { id: "home", label: "หน้าแรก", icon: Home, match: (r: Route) => r.name === "home" || r.name === "organizer" },
  { id: "explore", label: "สำรวจ", icon: Compass, match: (r: Route) => r.name === "explore" || r.name === "activity" },
  { id: "plans", label: "แผนของฉัน", icon: CalendarDays, match: (r: Route) => r.name === "plans" || r.name === "plan" || r.name === "planNew" },
  { id: "saved", label: "บันทึกไว้", icon: Bookmark, match: (r: Route) => r.name === "saved" },
];

function BottomNav({ route }: { route: Route }) {
  return (
    <nav aria-label="เมนูหลัก" className="bottom-nav no-print fixed inset-x-0 z-40 flex justify-center px-4">
      <ul className="flex w-full max-w-md items-center justify-between gap-1 rounded-full bg-olive p-2 shadow-[0_10px_30px_rgba(41,39,30,.25)]">
        {TABS.map((t) => {
          const on = t.match(route);
          const I = t.icon;
          return (
            <li key={t.id} className="flex-1">
              <a
                href={`#${t.id}`}
                aria-current={on ? "page" : undefined}
                className={`flex min-h-[52px] flex-col items-center justify-center gap-0.5 rounded-full px-1 text-[11px] font-semibold transition-colors sm:flex-row sm:gap-1.5 sm:text-[13px] ${
                  on ? "bg-yellow text-ink" : "text-white/90 hover:bg-white/10"
                }`}
              >
                <I size={20} aria-hidden />
                <span className="whitespace-nowrap">{t.label}</span>
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

function Toast() {
  const { toast, hideToast } = useStore();
  return (
    <div aria-live="polite" className="no-print pointer-events-none fixed inset-x-0 top-3 z-[60] flex justify-center px-4">
      {toast && (
        <div className="anim-rise pointer-events-auto flex max-w-md items-center gap-3 rounded-3xl bg-ink py-1.5 pl-4 pr-1.5 text-sm font-semibold text-white shadow-lg">
          <span className="py-1">{toast.msg}</span>
          {toast.action && (
            <button type="button" onClick={() => { toast.action!.run(); hideToast(); }} className="min-h-9 shrink-0 whitespace-nowrap rounded-full bg-yellow px-3 text-ink">
              {toast.action.label}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function StorageNotice() {
  const { storageOk, ready } = useStore();
  if (!ready || storageOk) return null;
  return (
    <p role="status" className="mt-3 rounded-2xl bg-warn-bg px-3 py-2 text-xs">
      เบราว์เซอร์นี้ไม่อนุญาตให้บันทึกในเครื่อง รายการโปรดและแผนจะหายเมื่อปิดหน้า
    </p>
  );
}

function Screens() {
  const route = useRoute();
  const wide = route.name === "plan" || route.name === "planNew";
  let el: React.ReactNode;
  switch (route.name) {
    case "home":
      el = <HomeScreen />;
      break;
    case "explore":
      el = <ExploreScreen key={route.category ?? "all"} initialCategory={route.category} />;
      break;
    case "activity":
      el = <ActivityDetail key={route.id} id={route.id} />;
      break;
    case "planNew":
      el = <Wizard key={route.demo ? "demo" : "new"} demo={route.demo} step={route.step} />;
      break;
    case "plans":
      el = <PlansScreen />;
      break;
    case "plan":
      el = <PlanScreen key={route.id} id={route.id} />;
      break;
    case "saved":
      el = <SavedScreen />;
      break;
    case "organizer":
      el = <OrganizerScreen />;
      break;
  }
  return (
    <>
      <a href="#main" className="skip-link no-print" onClick={(e) => { e.preventDefault(); document.getElementById("main")?.focus(); }}>
        ข้ามไปเนื้อหา
      </a>
      <main
        id="main"
        tabIndex={-1}
        className={`pb-nav mx-auto w-full px-4 outline-none sm:px-5 ${wide ? "max-w-5xl" : "max-w-3xl"}`}
      >
        <StorageNotice />
        {el}
      </main>
      <BottomNav route={route} />
      <Toast />
    </>
  );
}

export default function App() {
  useEffect(() => {
    if (getLocale() === "en") startEnglish();
  }, []);
  return (
    <StoreProvider>
      <Screens />
    </StoreProvider>
  );
}
