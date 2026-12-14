"use client";

import { useState } from "react";

export interface WeeklyPoint {
  /** e.g. "23 – 29 ноем." */
  label: string;
  /** short axis label, e.g. "23.11" */
  short: string;
  value: number;
}

const W = 480;
const H = 200;
const M = { top: 24, right: 12, bottom: 28, left: 40 };
const PLOT_W = W - M.left - M.right;
const PLOT_H = H - M.top - M.bottom;
const BAR_COLOR = "#e67300"; // primary-600, validated ≥3:1 against white
const fmt = new Intl.NumberFormat("bg-BG");

function niceMax(value: number) {
  if (value <= 0) return 4;
  const step = 10 ** Math.floor(Math.log10(value));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * step >= value) return m * step;
  return 10 * step;
}

/** Column with a 4px rounded top, square at the baseline. */
function columnPath(x: number, y: number, w: number, base: number) {
  const r = Math.min(4, w / 2, base - y);
  if (r <= 0) return "";
  return `M${x},${base}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${base}Z`;
}

export function WeeklyChart({
  points,
  unit,
  title,
}: {
  points: WeeklyPoint[];
  /** plural noun for the tooltip, e.g. "посещения" */
  unit: string;
  title: string;
}) {
  const [active, setActive] = useState<number | null>(null);

  if (points.length === 0) {
    return <p className="text-sm text-neutral-500">Все още няма достатъчно данни за цяла седмица.</p>;
  }

  const max = niceMax(Math.max(...points.map((p) => p.value)));
  const ticks = [0, max / 2, max];
  const band = PLOT_W / points.length;
  const barW = Math.min(24, band * 0.6);
  const base = M.top + PLOT_H;
  const y = (v: number) => M.top + PLOT_H - (v / max) * PLOT_H;
  const labelEvery = Math.ceil(points.length / 8);
  const last = points.length - 1;

  return (
    <div>
      <div className="relative">
        <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={title}>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={M.left} x2={W - M.right} y1={y(t)} y2={y(t)} stroke="#e7e5e4" strokeWidth={1} />
              <text
                x={M.left - 8}
                y={y(t)}
                textAnchor="end"
                dominantBaseline="middle"
                className="fill-neutral-500 text-[12px] tabular-nums"
              >
                {fmt.format(t)}
              </text>
            </g>
          ))}

          {points.map((p, i) => {
            const cx = M.left + band * i + band / 2;
            const isActive = active === i;
            return (
              <g
                key={p.label}
                tabIndex={0}
                role="img"
                aria-label={`${p.label}: ${fmt.format(p.value)} ${unit}`}
                onPointerEnter={() => setActive(i)}
                onPointerLeave={() => setActive(null)}
                onFocus={() => setActive(i)}
                onBlur={() => setActive(null)}
                className="cursor-default outline-none"
              >
                <rect x={cx - band / 2} y={M.top} width={band} height={PLOT_H} fill="transparent" />
                <path
                  d={columnPath(cx - barW / 2, y(p.value), barW, base)}
                  fill={BAR_COLOR}
                  opacity={active === null || isActive ? 1 : 0.55}
                />
                {i === last && (
                  <text
                    x={cx}
                    y={y(p.value) - 6}
                    textAnchor="middle"
                    className="fill-neutral-900 text-[12px] font-semibold"
                  >
                    {fmt.format(p.value)}
                  </text>
                )}
                {(i % labelEvery === 0 || i === last) && (
                  <text x={cx} y={H - 8} textAnchor="middle" className="fill-neutral-500 text-[12px]">
                    {p.short}
                  </text>
                )}
              </g>
            );
          })}
          <line x1={M.left} x2={W - M.right} y1={base} y2={base} stroke="#d6d3d1" strokeWidth={1} />
        </svg>

        {active !== null && (
          <div
            className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 rounded-lg border border-neutral-200 bg-white px-3 py-2 text-sm shadow-md"
            style={{ left: `${((M.left + band * active + band / 2) / W) * 100}%` }}
          >
            <div className="font-semibold text-neutral-900">
              {fmt.format(points[active].value)} {unit}
            </div>
            <div className="text-xs text-neutral-500">{points[active].label}</div>
          </div>
        )}
      </div>

      <details className="mt-2 text-sm">
        <summary className="cursor-pointer text-neutral-500 hover:text-neutral-700">Покажи като таблица</summary>
        <table className="mt-2 w-full max-w-sm">
          <tbody>
            {points.map((p) => (
              <tr key={p.label} className="border-b border-neutral-100">
                <td className="py-1 text-neutral-600">{p.label}</td>
                <td className="py-1 text-right tabular-nums text-neutral-900">{fmt.format(p.value)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}
