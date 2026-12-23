import type { ButtonHTMLAttributes } from "react";

type Variant = "primary" | "secondary" | "ghost" | "danger";

const variants: Record<Variant, string> = {
  primary: "bg-primary text-on-primary hover:bg-primary-hover",
  secondary: "border border-line-strong bg-surface text-ink hover:bg-subtle",
  ghost: "text-muted hover:bg-subtle hover:text-ink",
  danger: "bg-[#b3402f] text-white hover:bg-[#983425]",
};

export function Button({ variant = "primary", className = "", type = "button", ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return <button type={type} className={`inline-flex h-11 items-center justify-center gap-2 whitespace-nowrap rounded-xl px-4 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-45 sm:h-10 ${variants[variant]} ${className}`} {...props} />;
}

/** Botão só com ícone. O rótulo é obrigatório porque é a única descrição que ele tem. */
export function IconButton({ label, className = "", tone = "default", ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string; tone?: "default" | "danger" }) {
  const hover = tone === "danger" ? "hover:bg-negative-soft hover:text-negative" : "hover:bg-subtle hover:text-ink";
  return <button type="button" aria-label={label} title={label} className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-muted transition-colors disabled:cursor-not-allowed disabled:opacity-45 sm:h-9 sm:w-9 ${hover} ${className}`} {...props} />;
}
