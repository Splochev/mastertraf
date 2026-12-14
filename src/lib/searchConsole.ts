/**
 * Google Search Console data for the admin dashboard (server only).
 *
 * Needs a service account that has access to the Search Console property:
 *   GSC_CLIENT_EMAIL  – client_email from the service account JSON key
 *   GSC_PRIVATE_KEY   – private_key from the same key (literal "\n" are accepted)
 *   GSC_SITE          – optional, defaults to sc-domain:mastertraf.net
 */
import crypto from "node:crypto";
import { unstable_cache } from "next/cache";

const DAY = 864e5;
/** Search Console data lags ~2 days; newer days are incomplete. */
const DATA_LAG_DAYS = 2;
const PERIOD_DAYS = 28;
const WEEKS_SHOWN = 26;

export interface Totals {
  clicks: number;
  impressions: number;
  ctr: number;
  position: number;
}

export interface Week {
  start: string;
  end: string;
  clicks: number;
  impressions: number;
}

export interface QueryRow extends Totals {
  query: string;
}

export interface PageRow extends Totals {
  path: string;
}

export interface Opportunity {
  query: string;
  path: string;
  impressions: number;
  position: number;
}

export interface DashboardData {
  periodStart: string;
  periodEnd: string;
  current: Totals;
  /** null when Search Console has no data for the whole previous period yet */
  previous: Totals | null;
  /** first day with data in Search Console */
  firstDataDate: string | null;
  weeks: Week[];
  queries: QueryRow[];
  pages: PageRow[];
  devices: { device: string; clicks: number; impressions: number }[];
  opportunities: Opportunity[];
  fetchedAt: string;
}

export function isSearchConsoleConfigured() {
  return Boolean(process.env.GSC_CLIENT_EMAIL && process.env.GSC_PRIVATE_KEY);
}

const iso = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (date: string, days: number) => iso(new Date(Date.parse(date) + days * DAY));
const b64url = (data: string | Buffer) => Buffer.from(data).toString("base64url");

async function getAccessToken(): Promise<string> {
  const email = process.env.GSC_CLIENT_EMAIL!;
  const key = process.env.GSC_PRIVATE_KEY!.replace(/\\n/g, "\n");
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claim = b64url(
    JSON.stringify({
      iss: email,
      scope: "https://www.googleapis.com/auth/webmasters.readonly",
      aud: "https://oauth2.googleapis.com/token",
      iat: now,
      exp: now + 3600,
    }),
  );
  const signature = crypto.sign("RSA-SHA256", Buffer.from(`${header}.${claim}`), key);
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: `${header}.${claim}.${b64url(signature)}`,
    }),
  });
  const json = await res.json();
  if (!res.ok || !json.access_token) throw new Error(`GSC token error: ${res.status}`);
  return json.access_token;
}

interface ApiRow {
  keys?: string[];
  clicks: number;
  impressions: number;
  ctr: number;
  position: number;
}

function makeQuery(token: string) {
  const site = process.env.GSC_SITE || "sc-domain:mastertraf.net";
  const url = `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(site)}/searchAnalytics/query`;
  return async (body: Record<string, unknown>): Promise<ApiRow[]> => {
    const res = await fetch(url, {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error(`GSC query error: ${res.status}`);
    const json = await res.json();
    return json.rows ?? [];
  };
}

const toTotals = (row: ApiRow | undefined): Totals => ({
  clicks: row?.clicks ?? 0,
  impressions: row?.impressions ?? 0,
  ctr: row?.ctr ?? 0,
  position: row?.position ?? 0,
});

/** "https://www.mastertraf.net/produkti/x" -> "/produkti/x" */
function toPath(url: string) {
  try {
    return decodeURIComponent(new URL(url).pathname).replace(/\/$/, "") || "/";
  } catch {
    return url;
  }
}

const byClicksThenImpressions = (a: Totals, b: Totals) =>
  b.clicks - a.clicks || b.impressions - a.impressions;

/** http:// and https://, www and non-www versions of a page count as one page. */
function mergeByPath(rows: ApiRow[]): PageRow[] {
  const merged = new Map<string, PageRow>();
  for (const r of rows) {
    const path = toPath(r.keys![0]);
    const m = merged.get(path) ?? { path, clicks: 0, impressions: 0, ctr: 0, position: 0 };
    m.position = (m.position * m.impressions + r.position * r.impressions) / (m.impressions + r.impressions || 1);
    m.clicks += r.clicks;
    m.impressions += r.impressions;
    m.ctr = m.impressions ? m.clicks / m.impressions : 0;
    merged.set(path, m);
  }
  return [...merged.values()];
}

async function fetchDashboardData(): Promise<DashboardData> {
  const query = makeQuery(await getAccessToken());

  const periodEnd = iso(new Date(Date.now() - DATA_LAG_DAYS * DAY));
  const periodStart = addDays(periodEnd, -(PERIOD_DAYS - 1));
  const prevEnd = addDays(periodStart, -1);
  const prevStart = addDays(prevEnd, -(PERIOD_DAYS - 1));
  const historyStart = addDays(periodEnd, -(WEEKS_SHOWN * 7 + 6));
  const period = { startDate: periodStart, endDate: periodEnd };

  const [daily, current, previous, queries, pages, devices, queryPages] = await Promise.all([
    query({ startDate: historyStart, endDate: periodEnd, dimensions: ["date"], rowLimit: 500 }),
    query(period),
    query({ startDate: prevStart, endDate: prevEnd }),
    query({ ...period, dimensions: ["query"], rowLimit: 200 }),
    query({ ...period, dimensions: ["page"], rowLimit: 200 }),
    query({ ...period, dimensions: ["device"] }),
    query({ ...period, dimensions: ["query", "page"], rowLimit: 500 }),
  ]);

  const firstDataDate = daily.length ? daily.map((r) => r.keys![0]).sort()[0] : null;

  // Whole weeks only (Monday–Sunday) so the last bar is never a half week.
  const byDate = new Map(daily.map((r) => [r.keys![0], r]));
  const weeks: Week[] = [];
  if (firstDataDate) {
    const first = new Date(firstDataDate);
    let monday = addDays(firstDataDate, -((first.getUTCDay() + 6) % 7));
    if (monday < firstDataDate) monday = addDays(monday, 7);
    for (; addDays(monday, 6) <= periodEnd; monday = addDays(monday, 7)) {
      const week: Week = { start: monday, end: addDays(monday, 6), clicks: 0, impressions: 0 };
      for (let i = 0; i < 7; i++) {
        const row = byDate.get(addDays(monday, i));
        week.clicks += row?.clicks ?? 0;
        week.impressions += row?.impressions ?? 0;
      }
      weeks.push(week);
    }
  }

  const opportunities = queryPages
    .filter((r) => r.clicks === 0 && r.impressions >= 10 && r.position <= 10)
    .sort((a, b) => b.impressions - a.impressions)
    .slice(0, 5)
    .map((r) => ({
      query: r.keys![0],
      path: toPath(r.keys![1]),
      impressions: r.impressions,
      position: r.position,
    }));

  return {
    periodStart,
    periodEnd,
    current: toTotals(current[0]),
    previous: firstDataDate && firstDataDate <= prevStart ? toTotals(previous[0]) : null,
    firstDataDate,
    weeks: weeks.slice(-WEEKS_SHOWN),
    queries: queries
      .map((r) => ({ query: r.keys![0], ...toTotals(r) }))
      .sort(byClicksThenImpressions)
      .slice(0, 15),
    pages: mergeByPath(pages).sort(byClicksThenImpressions).slice(0, 20),
    devices: devices.map((r) => ({
      device: r.keys![0],
      clicks: r.clicks,
      impressions: r.impressions,
    })),
    opportunities,
    fetchedAt: new Date().toISOString(),
  };
}

/** Cached for an hour – Search Console only updates once a day anyway. */
export const getDashboardData = unstable_cache(fetchDashboardData, ["gsc-dashboard"], {
  revalidate: 3600,
});
