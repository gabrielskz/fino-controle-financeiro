"use client";

import { useState } from "react";
import type { User } from "@supabase/supabase-js";
import { Calculator, ChartColumn, CreditCard, House, LogOut, Menu, Plus, Repeat2, Settings, Tags, type LucideIcon } from "lucide-react";

import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Logo } from "@/components/ui/surface";
import { createClient } from "@/lib/supabase/client";
import type { AppView } from "@/lib/types";

interface NavigationProps {
  user: User;
  name: string;
  active: AppView;
  onNavigate: (view: AppView) => void;
  onNewEntry: () => void;
  onCalculator: () => void;
}

const items: Record<AppView, { label: string; icon: LucideIcon }> = {
  overview: { label: "Visão geral", icon: House },
  recurrences: { label: "Recorrências", icon: Repeat2 },
  cards: { label: "Cartões", icon: CreditCard },
  reports: { label: "Relatórios", icon: ChartColumn },
  categories: { label: "Categorias", icon: Tags },
  settings: { label: "Conta", icon: Settings },
};

const desktopOrder: AppView[] = ["overview", "recurrences", "cards", "reports", "categories", "settings"];
const rowClass = "flex h-11 w-full items-center gap-3 rounded-xl px-3 text-sm font-medium text-muted transition-colors hover:bg-subtle hover:text-ink lg:h-10";

function signOut() {
  void createClient().auth.signOut();
}

export function Sidebar({ user, name, active, onNavigate, onNewEntry, onCalculator }: NavigationProps) {
  return <aside className="sticky top-0 hidden h-dvh flex-col overflow-y-auto border-r border-line bg-surface px-3 py-5 lg:flex">
    <div className="px-3"><Logo /></div>
    <Button onClick={onNewEntry} className="mb-5 mt-6 w-full"><Plus size={18} /> Novo lançamento</Button>
    <nav aria-label="Principal" className="space-y-1">{desktopOrder.map((view) => {
      const { label, icon: Icon } = items[view];
      const current = active === view;
      return <button key={view} type="button" aria-current={current ? "page" : undefined} onClick={() => onNavigate(view)} className={current ? "flex h-10 w-full items-center gap-3 rounded-xl bg-subtle px-3 text-sm font-semibold" : rowClass}><Icon size={18} /> {label}</button>;
    })}</nav>
    <div className="mt-auto space-y-1 pt-6">
      <button type="button" onClick={onCalculator} className={rowClass}><Calculator size={18} /> Calculadora</button>
      <ThemeToggle className={rowClass} />
      <div className="mt-3 border-t border-line pt-3"><div className="px-3 pb-1">{name && <p className="truncate text-sm font-medium" title={name}>{name}</p>}<p className="truncate text-xs text-muted" title={user.email}>{user.email}</p></div><button type="button" onClick={signOut} className={rowClass}><LogOut size={18} /> Sair</button></div>
    </div>
  </aside>;
}

export function MobileNav({ user, active, onNavigate, onNewEntry, onCalculator }: NavigationProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const inMenu = active === "cards" || active === "categories" || active === "settings";

  function go(action: () => void) {
    setMenuOpen(false);
    action();
  }

  return <>
    <nav aria-label="Principal" className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 items-center border-t border-line bg-surface px-1 pb-[env(safe-area-inset-bottom)] lg:hidden">
      <Tab icon={House} label="Início" current={active === "overview"} onClick={() => onNavigate("overview")} />
      <Tab icon={Repeat2} label="Recorrentes" current={active === "recurrences"} onClick={() => onNavigate("recurrences")} />
      <button type="button" onClick={onNewEntry} aria-label="Novo lançamento" className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-primary text-on-primary"><Plus size={22} /></button>
      <Tab icon={ChartColumn} label="Relatórios" current={active === "reports"} onClick={() => onNavigate("reports")} />
      <Tab icon={Menu} label="Mais" current={inMenu} onClick={() => setMenuOpen(true)} />
    </nav>
    {menuOpen && <Dialog title="Mais opções" description={user.email} size="sm" onClose={() => setMenuOpen(false)}>
      <div className="-mx-3 space-y-1">
        <button type="button" onClick={() => go(() => onNavigate("cards"))} className={rowClass}><CreditCard size={18} /> Cartões</button>
        <button type="button" onClick={() => go(() => onNavigate("categories"))} className={rowClass}><Tags size={18} /> Categorias</button>
        <button type="button" onClick={() => go(() => onNavigate("settings"))} className={rowClass}><Settings size={18} /> Conta</button>
        <button type="button" onClick={() => go(onCalculator)} className={rowClass}><Calculator size={18} /> Calculadora</button>
        <ThemeToggle className={rowClass} />
        <button type="button" onClick={signOut} className={rowClass}><LogOut size={18} /> Sair</button>
      </div>
    </Dialog>}
  </>;
}

function Tab({ icon: Icon, label, current, onClick }: { icon: LucideIcon; label: string; current: boolean; onClick: () => void }) {
  return <button type="button" onClick={onClick} aria-current={current ? "page" : undefined} className={`flex h-16 min-w-0 flex-col items-center justify-center gap-1 text-[11px] ${current ? "font-semibold text-ink" : "font-medium text-muted"}`}><Icon size={20} strokeWidth={current ? 2.4 : 1.9} />{label}</button>;
}
