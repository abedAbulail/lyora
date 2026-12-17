"use client";

import { createContext, useContext, useId, useState, type ReactNode } from "react";
import type { Language } from "@/lib/restaurant-i18n";

const SidebarContext = createContext<{
  open: boolean;
  sidebarId: string;
  toggle: () => void;
  lang: Language;
} | null>(null);

export function RestaurantFrame({ sidebar, children, lang }: { sidebar: ReactNode; children: ReactNode; lang: Language }) {
  const [open, setOpen] = useState(true);
  const sidebarId = useId();
  return <SidebarContext.Provider value={{ open, sidebarId, toggle: () => setOpen(value => !value), lang }}>
    <div className="rw-shell" data-sidebar-open={open}>
      <aside id={sidebarId} className="rw-sidebar" hidden={!open}>{sidebar}</aside>
      {children}
    </div>
  </SidebarContext.Provider>;
}

export function RestaurantSidebarToggle() {
  const sidebar = useContext(SidebarContext);
  if (!sidebar) throw new Error("Sidebar toggle requires RestaurantFrame");
  const label = sidebar.lang === "ar"
    ? sidebar.open ? "إغلاق القائمة الجانبية" : "فتح القائمة الجانبية"
    : sidebar.open ? "Close sidebar" : "Open sidebar";
  return <button type="button" className="rw-topbar-symbol rw-sidebar-toggle" onClick={sidebar.toggle} aria-controls={sidebar.sidebarId} aria-expanded={sidebar.open} aria-label={label} title={label}>
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/></svg>
  </button>;
}
