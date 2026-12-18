"use client";

import * as React from "react";
import { useReducedMotion } from "framer-motion";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { compactInr, formatInr } from "@/lib/utils";

const BLUE = "#2563EB";
const TEAL = "#14B8A6";
const GRID = "#E2E8F0";
const TICK = { fill: "#475569", fontSize: 12 };

interface Datum {
  label: string;
  value: number;
}

function SrTable({ caption, rows, unit }: { caption: string; rows: Datum[]; unit?: string }) {
  // sr-only sits on a div: a <table> ignores the 1px width and overflow clip, which widened the page at 375px.
  return (
    <div className="sr-only">
      <table>
        <caption>{caption}</caption>
        <thead>
          <tr>
            <th scope="col">Item</th>
            <th scope="col">Value</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.label}>
              <td>{r.label}</td>
              <td>
                {r.value}
                {unit ?? ""}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function ScoreRadar({ data, caption = "Category scores out of 10" }: { data: Datum[]; caption?: string }) {
  const animate = !useReducedMotion();
  return (
    <figure className="m-0">
      <div className="h-72 w-full" aria-hidden>
        <ResponsiveContainer width="100%" height="100%">
          <RadarChart data={data} outerRadius="70%">
            <PolarGrid stroke={GRID} />
            <PolarAngleAxis dataKey="label" tick={TICK} />
            <PolarRadiusAxis domain={[0, 10]} tick={false} axisLine={false} />
            <Radar dataKey="value" stroke={BLUE} fill={BLUE} fillOpacity={0.2} isAnimationActive={animate} />
            <Tooltip />
          </RadarChart>
        </ResponsiveContainer>
      </div>
      <figcaption className="sr-only">{caption}</figcaption>
      <SrTable caption={caption} rows={data} unit="/10" />
    </figure>
  );
}

export function ScoreBars({ data, caption = "Category scores out of 10" }: { data: Datum[]; caption?: string }) {
  const animate = !useReducedMotion();
  return (
    <figure className="m-0">
      <div className="space-y-3" aria-hidden>
        {data.map((d) => (
          <div key={d.label}>
            <div className="mb-1 flex justify-between text-sm">
              <span className="font-medium">{d.label}</span>
              <span className="font-semibold text-ink">{d.value}/10</span>
            </div>
            <div className="h-2.5 overflow-hidden rounded-full bg-slate-100">
              <div
                className={`h-full rounded-full bg-brand ${animate ? "transition-[width] duration-700" : ""}`}
                style={{ width: `${Math.max(0, Math.min(100, d.value * 10))}%` }}
              />
            </div>
          </div>
        ))}
      </div>
      <figcaption className="sr-only">{caption}</figcaption>
      <SrTable caption={caption} rows={data} unit="/10" />
    </figure>
  );
}

export function MiniGrowth({ data }: { data: { m: string; v: number }[] }) {
  const animate = !useReducedMotion();
  const rows = data.map((d) => ({ label: d.m, value: d.v }));
  return (
    <figure className="m-0">
      <div className="h-24 w-full" aria-hidden>
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 4, right: 0, left: 0, bottom: 0 }}>
            <defs>
              <linearGradient id="mg" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={TEAL} stopOpacity={0.35} />
                <stop offset="100%" stopColor={TEAL} stopOpacity={0} />
              </linearGradient>
            </defs>
            <Area type="monotone" dataKey="v" stroke={TEAL} strokeWidth={2} fill="url(#mg)" isAnimationActive={animate} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <SrTable caption="Illustrative demo growth values" rows={rows} />
    </figure>
  );
}

/** TAM / SAM / SOM bars. Only figures that exist are drawn; the caller shows cards for the missing ones. */
export function MarketFunnel({
  data,
  caption = "Market size estimates in rupees (AI estimates)",
}: {
  data: { label: string; value: number }[];
  caption?: string;
}) {
  const animate = !useReducedMotion();
  return (
    <figure className="m-0">
      <div className="h-56 w-full" aria-hidden>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} layout="vertical" margin={{ top: 4, right: 16, left: 8, bottom: 0 }}>
            <CartesianGrid stroke={GRID} horizontal={false} />
            <XAxis type="number" tick={TICK} tickLine={false} axisLine={{ stroke: GRID }} tickFormatter={(v: number) => compactInr(v)} />
            <YAxis type="category" dataKey="label" tick={TICK} tickLine={false} axisLine={false} width={48} />
            <Tooltip formatter={(v) => [formatInr(Number(v)), "AI estimate"]} />
            <Bar dataKey="value" name="AI estimate" fill={BLUE} radius={[0, 6, 6, 0]} isAnimationActive={animate} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <figcaption className="sr-only">{caption}</figcaption>
      <SrTable caption={caption} rows={data.map((d) => ({ label: d.label, value: d.value }))} unit=" rupees" />
    </figure>
  );
}

/** Y1-Y3 revenue and cost estimates. */
export function ProjectionChart({
  data,
  caption = "Three-year revenue and cost estimates in rupees (AI estimates)",
}: {
  data: { period: string; revenue_inr: number; costs_inr: number }[];
  caption?: string;
}) {
  const animate = !useReducedMotion();
  return (
    <figure className="m-0">
      <div className="h-64 w-full" aria-hidden>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 8, left: 8, bottom: 0 }}>
            <CartesianGrid stroke={GRID} vertical={false} />
            <XAxis dataKey="period" tick={TICK} tickLine={false} axisLine={{ stroke: GRID }} />
            <YAxis tick={TICK} tickLine={false} axisLine={false} tickFormatter={(v: number) => compactInr(v)} width={72} />
            <Tooltip formatter={(v, name) => [formatInr(Number(v)), String(name)]} />
            <Legend />
            <Bar dataKey="revenue_inr" name="Revenue (estimate)" fill={BLUE} radius={[6, 6, 0, 0]} isAnimationActive={animate} />
            <Bar dataKey="costs_inr" name="Costs (estimate)" fill={TEAL} radius={[6, 6, 0, 0]} isAnimationActive={animate} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <figcaption className="sr-only">{caption}</figcaption>
      <div className="sr-only">
        <table>
          <caption>{caption}</caption>
          <thead>
            <tr>
              <th scope="col">Period</th>
              <th scope="col">Revenue</th>
              <th scope="col">Costs</th>
            </tr>
          </thead>
          <tbody>
            {data.map((d) => (
              <tr key={d.period}>
                <td>{d.period}</td>
                <td>{formatInr(d.revenue_inr)}</td>
                <td>{formatInr(d.costs_inr)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  );
}

export function ProgressChart({
  data,
  title,
  doneLabel = "Generated",
  remainingLabel = "Not yet generated",
}: {
  data: { name: string; done: number; total: number }[];
  title: string;
  doneLabel?: string;
  remainingLabel?: string;
}) {
  const animate = !useReducedMotion();
  const rows = data.map((d) => ({ name: d.name.length > 14 ? `${d.name.slice(0, 13)}…` : d.name, full: d.name, done: d.done, remaining: Math.max(0, d.total - d.done) }));
  const table = data.map((d) => ({ label: d.name, value: d.done }));
  return (
    <figure className="m-0">
      <div className="h-60 w-full" aria-hidden>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
            <CartesianGrid stroke={GRID} vertical={false} />
            <XAxis dataKey="name" tick={TICK} tickLine={false} axisLine={{ stroke: GRID }} />
            <YAxis allowDecimals={false} tick={TICK} tickLine={false} axisLine={false} />
            <Tooltip />
            <Bar dataKey="done" name={doneLabel} stackId="a" fill={BLUE} radius={[0, 0, 0, 0]} isAnimationActive={animate} />
            <Bar dataKey="remaining" name={remainingLabel} stackId="a" fill="#DBEAFE" radius={[6, 6, 0, 0]} isAnimationActive={animate} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <figcaption className="sr-only">{title}</figcaption>
      <SrTable caption={title} rows={table} />
    </figure>
  );
}
