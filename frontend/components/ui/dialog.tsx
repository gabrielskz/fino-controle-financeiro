"use client";

import { useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { X } from "lucide-react";

import { Button, IconButton } from "@/components/ui/button";
import { Notice } from "@/components/ui/surface";
import { errorMessage } from "@/lib/errors";

interface DialogProps {
  title: string;
  description?: string;
  footer?: ReactNode;
  size?: "sm" | "md";
  drawer?: boolean;
  busy?: boolean;
  /** Sem botão de fechar, Esc ou clique fora: quem usa decide quando fechar. */
  required?: boolean;
  onClose: () => void;
  children?: ReactNode;
}

/** Usa o <dialog> do navegador, que já prende o foco, bloqueia o fundo e fecha com Esc. */
export function Dialog({ title, description, footer, size = "md", drawer = false, busy = false, required = false, onClose, children }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const locked = busy || required;

  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (!dialog.open) dialog.showModal();
    (dialog.querySelector<HTMLElement>("[data-autofocus]") ?? dialog).focus();
    return () => dialog.close();
  }, []);

  const shape = drawer
    ? "dialog-drawer ml-auto mr-0 my-0 h-dvh max-h-none w-full max-w-sm sm:border-l"
    : `mx-auto mb-0 mt-auto max-h-[92dvh] w-full max-w-none rounded-t-2xl sm:my-auto sm:rounded-2xl ${size === "sm" ? "sm:max-w-md" : "sm:max-w-lg"}`;

  return <dialog
    ref={ref}
    tabIndex={-1}
    aria-labelledby={titleId}
    closedby={required ? "none" : undefined}
    onCancel={(event) => { if (event.target !== event.currentTarget) return; event.preventDefault(); if (!locked) onClose(); }}
    onMouseDown={(event) => { if (event.target === event.currentTarget && !locked) onClose(); }}
    className={`dialog flex-col overflow-hidden border-line bg-surface p-0 text-ink shadow-pop outline-none open:flex ${shape}`}
  >
    <div className="flex items-start justify-between gap-4 px-5 pb-4 pt-5 sm:px-6">
      <div className="min-w-0"><h2 id={titleId} className="break-words text-lg font-semibold tracking-tight">{title}</h2>{description && <p className="mt-1 text-sm text-muted">{description}</p>}</div>
      {!required && <IconButton label="Fechar" onClick={onClose} disabled={busy} className="-mr-2 -mt-1.5"><X size={18} /></IconButton>}
    </div>
    <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-5 pt-1 sm:px-6 sm:pb-6">{children}</div>
    {footer && <div className="flex gap-2 border-t border-line px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] max-sm:*:flex-1 sm:justify-end sm:px-6">{footer}</div>}
  </dialog>;
}

export interface ConfirmOption<T extends string> { value: T; label: string; description: string }

interface ConfirmDialogProps<T extends string> {
  title: string;
  description?: string;
  confirmLabel: string;
  busyLabel?: string;
  options?: ConfirmOption<T>[];
  onConfirm: (choice: T) => Promise<void>;
  onClose: () => void;
}

/** Confirma uma exclusão. Com `options`, a pessoa escolhe o alcance antes de confirmar. */
export function ConfirmDialog<T extends string>({ title, description, confirmLabel, busyLabel = "Excluindo...", options = [], onConfirm, onClose }: ConfirmDialogProps<T>) {
  const [choice, setChoice] = useState(options[0]?.value);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function confirm() {
    setBusy(true);
    setError("");
    try {
      await onConfirm(choice as T);
      onClose();
    } catch (caught) {
      setError(errorMessage(caught));
      setBusy(false);
    }
  }

  return <Dialog size="sm" title={title} description={description} busy={busy} onClose={onClose} footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>Cancelar</Button><Button variant="danger" onClick={() => void confirm()} disabled={busy}>{busy ? busyLabel : confirmLabel}</Button></>}>
    {(options.length > 0 || error) && <div className="space-y-2">
      {options.map((option) => <label key={option.value} className="flex cursor-pointer gap-3 rounded-xl border border-line p-3.5 has-checked:border-ink has-checked:bg-subtle"><input type="radio" name="confirm-choice" checked={choice === option.value} onChange={() => setChoice(option.value)} className="mt-0.5 h-4 w-4 shrink-0 accent-(--primary)" /><span><span className="block text-sm font-medium">{option.label}</span><span className="mt-0.5 block text-sm text-muted">{option.description}</span></span></label>)}
      {error && <Notice tone="error">{error}</Notice>}
    </div>}
  </Dialog>;
}
