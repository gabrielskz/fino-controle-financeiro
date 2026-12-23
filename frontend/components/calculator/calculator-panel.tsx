"use client";

import { useState } from "react";
import { Delete } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { formatCurrency } from "@/lib/format";
import type { EntryKind } from "@/lib/types";

type Operation = "+" | "-" | "*" | "/";

export function CalculatorPanel({ open, onClose, onCreateEntry }: { open: boolean; onClose: () => void; onCreateEntry: (kind: EntryKind, amountCents: number) => void }) {
  const [display, setDisplay] = useState("0");
  const [accumulator, setAccumulator] = useState<number | null>(null);
  const [operation, setOperation] = useState<Operation | null>(null);
  const [waitingForValue, setWaitingForValue] = useState(false);
  const [history, setHistory] = useState<string[]>([]);

  if (!open) return null;

  const currentValue = parseDisplay(display);
  const amountCents = Math.round(Math.abs(currentValue) * 100);

  function inputDigit(digit: string) {
    if (waitingForValue) {
      setDisplay(digit);
      setWaitingForValue(false);
      return;
    }
    const digits = display.replace(/\D/g, "");
    if (digits.length >= 14) return;
    setDisplay(display === "0" ? digit : `${display}${digit}`);
  }

  function inputDecimal() {
    if (waitingForValue) {
      setDisplay("0,");
      setWaitingForValue(false);
    } else if (!display.includes(",")) {
      setDisplay(`${display},`);
    }
  }

  function chooseOperation(nextOperation: Operation) {
    const value = parseDisplay(display);
    if (accumulator === null) {
      setAccumulator(value);
    } else if (operation && !waitingForValue) {
      const result = calculate(accumulator, value, operation);
      setAccumulator(result);
      setDisplay(formatDisplay(result));
    }
    setOperation(nextOperation);
    setWaitingForValue(true);
  }

  function equals() {
    if (accumulator === null || !operation || waitingForValue) return;
    const value = parseDisplay(display);
    const result = calculate(accumulator, value, operation);
    setHistory((items) => [`${formatDisplay(accumulator)} ${operationSymbol(operation)} ${formatDisplay(value)} = ${formatDisplay(result)}`, ...items].slice(0, 4));
    setDisplay(formatDisplay(result));
    setAccumulator(null);
    setOperation(null);
    setWaitingForValue(true);
  }

  function clear() {
    setDisplay("0");
    setAccumulator(null);
    setOperation(null);
    setWaitingForValue(false);
  }

  function removeDigit() {
    if (waitingForValue) return;
    setDisplay((value) => value.length > 1 ? value.slice(0, -1) : "0");
  }

  function applyPercent() {
    setDisplay(formatDisplay(parseDisplay(display) / 100));
    setWaitingForValue(false);
  }

  function createEntryFromResult(kind: EntryKind) {
    if (!amountCents) return;
    onCreateEntry(kind, amountCents);
    onClose();
  }

  return <Dialog drawer title="Calculadora" onClose={onClose} footer={<div className="flex-1"><p className="mb-3 text-sm text-muted">Usar <strong className="font-semibold text-ink tabular-nums">{formatCurrency(amountCents)}</strong> em um lançamento</p><div className="grid grid-cols-2 gap-2"><Button variant="secondary" onClick={() => createEntryFromResult("expense")} disabled={!amountCents}>Nova despesa</Button><Button variant="secondary" onClick={() => createEntryFromResult("income")} disabled={!amountCents}>Nova receita</Button></div></div>}>
    <div className="rounded-2xl bg-subtle p-4 text-right tabular-nums" aria-live="polite">
      <p className="h-5 truncate text-sm text-muted">{accumulator !== null && operation ? `${formatDisplay(accumulator)} ${operationSymbol(operation)}` : ""}</p>
      <p className="mt-1 overflow-x-auto text-4xl font-semibold tracking-tight">{display}</p>
    </div>

    <div className="mt-4 grid grid-cols-4 gap-2">
      <CalculatorButton label="C" onClick={clear} />
      <CalculatorButton label="%" onClick={applyPercent} />
      <CalculatorButton label="Apagar" onClick={removeDigit} icon={<Delete size={18} />} />
      <CalculatorButton label="÷" onClick={() => chooseOperation("/")} tone="operator" />
      {[["7", "8", "9"], ["4", "5", "6"], ["1", "2", "3"]].map((row, index) => <div key={row[0]} className="contents">{row.map((digit) => <CalculatorButton key={digit} label={digit} onClick={() => inputDigit(digit)} />)}<CalculatorButton label={["×", "−", "+"][index]} onClick={() => chooseOperation((["*", "-", "+"] as Operation[])[index])} tone="operator" /></div>)}
      <CalculatorButton label="±" onClick={() => { setDisplay(formatDisplay(-parseDisplay(display))); setWaitingForValue(false); }} />
      <CalculatorButton label="0" onClick={() => inputDigit("0")} />
      <CalculatorButton label="," onClick={inputDecimal} />
      <CalculatorButton label="=" onClick={equals} tone="equals" />
    </div>

    {history.length > 0 && <div className="mt-6"><div className="mb-2 flex items-center justify-between text-sm"><h3 className="font-semibold">Histórico</h3><button type="button" onClick={() => setHistory([])} className="font-medium text-muted hover:text-ink">Limpar</button></div><ul className="space-y-1.5 text-right text-sm tabular-nums text-muted">{history.map((item, index) => <li key={`${item}-${index}`} className="truncate">{item}</li>)}</ul></div>}
  </Dialog>;
}

function CalculatorButton({ label, onClick, tone = "default", icon }: { label: string; onClick: () => void; tone?: "default" | "operator" | "equals"; icon?: React.ReactNode }) {
  const style = tone === "equals" ? "bg-lime text-on-lime hover:bg-[#c6ee4d]" : tone === "operator" ? "bg-subtle hover:bg-line" : "border border-line hover:bg-subtle";
  return <button type="button" onClick={onClick} aria-label={label} className={`flex h-14 items-center justify-center rounded-xl text-lg font-medium transition-colors ${style}`}>{icon ?? label}</button>;
}

function parseDisplay(value: string): number {
  const parsed = Number(value.replace(",", "."));
  return Number.isFinite(parsed) ? parsed : 0;
}

function formatDisplay(value: number): string {
  if (!Number.isFinite(value)) return "0";
  const rounded = Math.round((value + Number.EPSILON) * 100000000) / 100000000;
  return new Intl.NumberFormat("pt-BR", { useGrouping: false, maximumFractionDigits: 8 }).format(rounded);
}

function calculate(left: number, right: number, operation: Operation): number {
  if (operation === "+") return left + right;
  if (operation === "-") return left - right;
  if (operation === "*") return left * right;
  return right === 0 ? 0 : left / right;
}

function operationSymbol(operation: Operation): string {
  return operation === "*" ? "×" : operation === "/" ? "÷" : operation === "-" ? "−" : "+";
}
