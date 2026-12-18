import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const inr = new Intl.NumberFormat("en-IN");

export function formatInr(n: number | null | undefined): string {
  if (n === null || n === undefined) return "Not set";
  return `Rs ${inr.format(n)}`;
}

/** Indian digit grouping for an input being typed (digits only). */
export function groupIndian(raw: string | number | null | undefined): string {
  const digits = String(raw ?? "").replace(/\D/g, "");
  if (!digits) return "";
  return inr.format(Number(digits));
}

export function parseGrouped(v: string): number | undefined {
  const digits = v.replace(/\D/g, "");
  return digits ? Number(digits) : undefined;
}

/** Short Indian units for chart axes: 1.5 Cr, 12 L, otherwise grouped digits. */
export function compactInr(n: number): string {
  const a = Math.abs(n);
  const trim = (v: number) => String(Number(v.toFixed(1)));
  if (a >= 1e7) return `Rs ${trim(n / 1e7)} Cr`;
  if (a >= 1e5) return `Rs ${trim(n / 1e5)} L`;
  return `Rs ${inr.format(n)}`;
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return "";
  return new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");
}

export function humanize(key: string): string {
  const s = key.replace(/_/g, " ");
  return s.charAt(0).toUpperCase() + s.slice(1);
}
