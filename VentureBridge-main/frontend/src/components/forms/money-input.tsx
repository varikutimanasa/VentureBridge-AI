"use client";

import * as React from "react";
import { Input } from "@/components/ui/input";
import { groupIndian, parseGrouped } from "@/lib/utils";

interface Props extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange"> {
  value: number | null | undefined;
  onChange: (v: number | undefined) => void;
}

/** Rupee amount input that shows Indian digit grouping (12,00,000) and stores a plain number. */
export const MoneyInput = React.forwardRef<HTMLInputElement, Props>(({ value, onChange, ...props }, ref) => (
  <div className="relative">
    <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm font-semibold text-muted-onblue">Rs</span>
    <Input
      ref={ref}
      inputMode="numeric"
      autoComplete="off"
      className="pl-9"
      value={groupIndian(value)}
      onChange={(e) => onChange(parseGrouped(e.target.value))}
      {...props}
    />
  </div>
));
MoneyInput.displayName = "MoneyInput";
