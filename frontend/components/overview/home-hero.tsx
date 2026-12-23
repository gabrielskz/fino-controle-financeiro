import { CheckCheck } from "lucide-react";

import { MonthSwitcher } from "@/components/overview/month-switcher";
import { formatCurrency, formatMonth } from "@/lib/format";
import type { DashboardData } from "@/lib/types";

interface HomeHeroProps {
  name: string;
  month: string;
  data: DashboardData | null;
  loading: boolean;
  onMonthChange: (month: string) => void;
  /** Presente só quando a pessoa adiou o pedido do nome. */
  onAddName?: () => void;
  onPayAll: () => void;
}

/** Abertura da página inicial: saudação, saldo do mês e quanto das despesas já foi pago. */
export function HomeHero({ name, month, data, loading, onMonthChange, onAddName, onPayAll }: HomeHeroProps) {
  const balance = data?.balance_cents ?? 0;
  const expense = data?.expense_cents ?? 0;
  const paidPercent = !loading && expense ? Math.floor((data?.paid_expense_cents ?? 0) / expense * 100) : 0;
  const monthName = formatMonth(month).split(" ")[0].toLocaleLowerCase("pt-BR");

  // No celular o painel encosta nas bordas e passa por trás da barra de status.
  return <section aria-label="Resumo do mês" className="relative bg-hero text-white max-sm:-mx-4 max-sm:-mt-[max(1.25rem,env(safe-area-inset-top))] max-sm:rounded-b-3xl max-sm:pt-[env(safe-area-inset-top)] sm:rounded-3xl">
    <div className="relative px-5 pb-6 pt-8 sm:p-8 lg:p-10">
      <header className="flex flex-wrap items-start justify-between gap-x-8 gap-y-6">
        <div className="min-w-0 max-w-full sm:flex-1">
          <h1 className="text-balance break-words text-4xl font-semibold leading-[1.1] tracking-tight lg:text-5xl">{name ? <>Olá, <span className="text-lime">{name}</span></> : "Olá!"}</h1>
          <p className="mt-3 text-base text-white/75 lg:text-lg">Essas são suas contas de {monthName}.</p>
          {!name && onAddName && <button type="button" onClick={onAddName} className="mt-2 text-sm font-semibold text-lime underline underline-offset-4">Colocar meu nome</button>}
        </div>
        <MonthSwitcher month={month} onChange={onMonthChange} />
      </header>

      <div className="mt-8 flex flex-wrap items-end justify-between gap-x-10 gap-y-7 sm:mt-12">
        <div className="min-w-0">
          <p className="text-sm text-white/75">Saldo previsto</p>
          <p className="mt-1 text-4xl font-semibold tracking-tight tabular-nums lg:text-5xl">{loading ? "..." : formatCurrency(balance)}</p>
          <p className="mt-2 text-sm text-white/75">{!loading && balance < 0 ? "As despesas passam das receitas" : "Receitas menos despesas do mês"}</p>
        </div>
        <div className="flex items-center gap-4 max-sm:w-full">
          {(loading || expense > 0) && <PaidRing percent={paidPercent} />}
          <div className="min-w-0">
            <p className="text-sm font-medium">{loading ? "Carregando..." : expense ? "das despesas pagas" : "Nenhuma despesa neste mês"}</p>
            {!loading && Boolean(data?.pending_expense_cents) && <button type="button" onClick={onPayAll} className="mt-2 inline-flex h-10 items-center gap-2 rounded-xl bg-white/12 px-3.5 text-sm font-semibold transition-colors hover:bg-white/20 sm:h-9"><CheckCheck size={17} /> Quitar pendentes</button>}
          </div>
        </div>
      </div>
    </div>
  </section>;
}

function PaidRing({ percent }: { percent: number }) {
  return <div className="relative h-20 w-20 shrink-0">
    <svg viewBox="0 0 80 80" aria-hidden="true" className="h-full w-full -rotate-90 fill-none stroke-[7]">
      <circle cx="40" cy="40" r="36" className="stroke-white/15" />
      <circle cx="40" cy="40" r="36" pathLength={100} strokeDasharray={`${percent} 100`} className="stroke-white transition-[stroke-dasharray] duration-700 ease-out" />
    </svg>
    <span className="absolute inset-0 flex items-center justify-center text-lg font-semibold tabular-nums">{percent}%</span>
  </div>;
}
