import {
  getDashboardData,
  isSearchConsoleConfigured,
  type DashboardData,
  type Totals,
} from "@/lib/searchConsole";
import { getCategories, getProducts } from "@/data/products";
import { getServices } from "@/data/services";
import { WeeklyChart, type WeeklyPoint } from "@/components/admin/WeeklyChart";

const num = new Intl.NumberFormat("bg-BG");
const dec = new Intl.NumberFormat("bg-BG", { maximumFractionDigits: 1, minimumFractionDigits: 1 });
const pct = new Intl.NumberFormat("bg-BG", { style: "percent", maximumFractionDigits: 1 });

const dateFmt = (date: string, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "long" }) =>
  new Date(date).toLocaleDateString("bg-BG", { ...opts, timeZone: "UTC" });

const STATIC_PAGES: Record<string, string> = {
  "/": "Начална страница",
  "/produkti": "Продукти",
  "/uslugi": "Услуги",
  "/za-nas": "За нас",
  "/kontakti": "Контакти",
  "/galeriya": "Галерия",
  "/sitemap-html": "Карта на сайта",
};

async function getPageNames(): Promise<Record<string, string>> {
  const names: Record<string, string> = { ...STATIC_PAGES };
  try {
    const [products, services, categories] = await Promise.all([getProducts(), getServices(), getCategories()]);
    for (const p of products) names[`/produkti/${p.slug}`] = p.nameBg;
    for (const s of services) names[`/uslugi/${s.slug}`] = s.titleBg;
    for (const c of categories) names[`/produkti/kategoriya/${c.slug}`] = `Категория: ${c.name}`;
  } catch {
    // names are cosmetic – fall back to the URL
  }
  return names;
}

function weekPoints(data: DashboardData, key: "clicks" | "impressions"): WeeklyPoint[] {
  return data.weeks.map((w) => ({
    label: `${dateFmt(w.start, { day: "numeric", month: "short" })} – ${dateFmt(w.end, { day: "numeric", month: "short" })}`,
    short: dateFmt(w.start, { day: "2-digit", month: "2-digit" }),
    value: w[key],
  }));
}

/* ---------- small presentational pieces ---------- */

function Change({ current, previous, lowerIsBetter = false }: { current: number; previous: number; lowerIsBetter?: boolean }) {
  if (!previous) return null;
  const diff = lowerIsBetter ? previous - current : current - previous;
  const rel = diff / previous;
  if (Math.abs(rel) < 0.05) {
    return <p className="mt-2 text-sm text-neutral-500">→ почти без промяна спрямо предходните 28 дни</p>;
  }
  const better = diff > 0;
  const amount = lowerIsBetter ? `${dec.format(Math.abs(diff))} места` : pct.format(Math.abs(rel));
  return (
    <p className={`mt-2 text-sm font-medium ${better ? "text-green-700" : "text-red-700"}`}>
      {better ? "▲" : "▼"} {better ? "по-добре" : "по-зле"} с {amount}{" "}
      <span className="font-normal text-neutral-500">спрямо предходните 28 дни</span>
    </p>
  );
}

function StatTile({
  label,
  value,
  explanation,
  current,
  previous,
  field,
  lowerIsBetter,
}: {
  label: string;
  value: string;
  explanation: string;
  current: Totals;
  previous: Totals | null;
  field: keyof Totals;
  lowerIsBetter?: boolean;
}) {
  return (
    <div className="rounded-xl border border-neutral-200 bg-white p-5">
      <p className="text-sm font-medium text-neutral-600">{label}</p>
      <p className="mt-1 text-3xl font-semibold text-neutral-900">{value}</p>
      <p className="mt-1 text-sm text-neutral-500">{explanation}</p>
      {previous && <Change current={current[field]} previous={previous[field]} lowerIsBetter={lowerIsBetter} />}
    </div>
  );
}

function PositionBadge({ position }: { position: number }) {
  const [text, cls] =
    position <= 3
      ? ["✓ най-отгоре", "bg-green-100 text-green-800"]
      : position <= 10
        ? ["✓ първа страница", "bg-green-50 text-green-700"]
        : position <= 20
          ? ["втора страница", "bg-amber-50 text-amber-800"]
          : ["по-назад", "bg-neutral-100 text-neutral-600"];
  return <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${cls}`}>{text}</span>;
}

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-neutral-200 bg-white p-5">
      <h2 className="text-lg font-semibold text-neutral-900">{title}</h2>
      {hint && <p className="mt-1 text-sm text-neutral-500">{hint}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

const DEVICE_NAMES: Record<string, string> = { MOBILE: "Телефон", DESKTOP: "Компютър", TABLET: "Таблет" };

/* ---------- page ---------- */

export async function SearchConsoleDashboard() {
  if (!isSearchConsoleConfigured()) {
    return (
      <div className="max-w-2xl">
        <h1 className="text-2xl font-bold text-neutral-900">Табло</h1>
        <p className="mt-4 rounded-lg bg-amber-50 p-4 text-sm text-amber-900">
          Връзката с Google Search Console не е настроена. Добавете променливите GSC_CLIENT_EMAIL и
          GSC_PRIVATE_KEY в настройките на сайта (Vercel → Settings → Environment Variables).
        </p>
      </div>
    );
  }

  let data: DashboardData;
  try {
    data = await getDashboardData();
  } catch (error) {
    console.error("Search Console dashboard:", error);
    return (
      <div className="max-w-2xl">
        <h1 className="text-2xl font-bold text-neutral-900">Табло</h1>
        <p className="mt-4 rounded-lg bg-red-50 p-4 text-sm text-red-800">
          Данните от Google не можаха да се заредят в момента. Опитайте отново след малко.
        </p>
      </div>
    );
  }

  const names = await getPageNames();
  const { current, previous } = data;
  const comparisonFrom =
    !previous && data.firstDataDate
      ? dateFmt(new Date(Date.parse(data.firstDataDate) + 58 * 864e5).toISOString())
      : null;
  const clickChange = previous?.clicks ? (current.clicks - previous.clicks) / previous.clicks : null;
  const totalDeviceClicks = data.devices.reduce((s, d) => s + d.clicks, 0);

  return (
    <div className="max-w-6xl space-y-6">
      <header>
        <h1 className="text-2xl font-bold text-neutral-900">Табло – как се представя сайтът в Google</h1>
        <p className="mt-1 text-sm text-neutral-500">
          Последните 28 дни: {dateFmt(data.periodStart)} – {dateFmt(data.periodEnd)}. Google подава данните с около 2
          дни закъснение, затова последните дни още не се виждат.
        </p>
      </header>

      {/* Plain-language summary */}
      <div className="rounded-xl border border-primary-200 bg-primary-50 p-5 text-neutral-800">
        <h2 className="font-semibold text-neutral-900">Накратко</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-relaxed">
          <li>
            Сайтът е показан <strong>{num.format(current.impressions)} пъти</strong> в резултатите на Google и{" "}
            <strong>{num.format(current.clicks)} пъти</strong> някой е кликнал, за да влезе в него.
          </li>
          {clickChange !== null && Math.abs(clickChange) >= 0.05 && (
            <li>
              Посещенията от Google са с <strong>{pct.format(Math.abs(clickChange))}</strong>{" "}
              {clickChange > 0 ? "повече" : "по-малко"} от предходните 28 дни.
            </li>
          )}
          {clickChange !== null && Math.abs(clickChange) < 0.05 && (
            <li>Посещенията от Google са почти същите като в предходните 28 дни.</li>
          )}
          {comparisonFrom && (
            <li>
              Google има данни за сайта едва от {dateFmt(data.firstDataDate!)}, затова сравнение с предходен период ще
              има след {comparisonFrom}.
            </li>
          )}
          {data.queries[0] && (
            <li>
              Най-много посещения идват от търсене на <strong>„{data.queries[0].query}“</strong>.
            </li>
          )}
          {current.position > 0 && (
            <li>
              Средно сайтът е на <strong>{dec.format(current.position)} място</strong> в резултатите
              {current.position <= 10 ? " – тоест на първата страница на Google." : "."}
            </li>
          )}
        </ul>
      </div>

      {/* KPI row */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile
          label="Посещения от Google"
          value={num.format(current.clicks)}
          explanation="пъти някой е кликнал към сайта от търсене в Google"
          current={current}
          previous={previous}
          field="clicks"
        />
        <StatTile
          label="Показвания в Google"
          value={num.format(current.impressions)}
          explanation="пъти сайтът се е появил в резултатите при търсене"
          current={current}
          previous={previous}
          field="impressions"
        />
        <StatTile
          label="Средно място в резултатите"
          value={current.position ? dec.format(current.position) : "–"}
          explanation="1 е най-отгоре; от 1 до 10 е първата страница. По-малкото е по-добре."
          current={current}
          previous={previous}
          field="position"
          lowerIsBetter
        />
        <StatTile
          label="Колко от видялите са влезли"
          value={pct.format(current.ctr)}
          explanation="от хората, които са видели сайта в Google, толкова са кликнали"
          current={current}
          previous={previous}
          field="ctr"
        />
      </div>

      {/* Weekly trend – two charts, one measure each */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Section title="Посещения от Google по седмици" hint="Ако стълбовете растат надясно, сайтът набира посетители.">
          <WeeklyChart
            points={weekPoints(data, "clicks")}
            unit="посещения"
            title="Посещения от Google по седмици"
          />
        </Section>
        <Section title="Показвания в Google по седмици" hint="Колко пъти седмично сайтът се е появил в търсенето.">
          <WeeklyChart
            points={weekPoints(data, "impressions")}
            unit="показвания"
            title="Показвания в Google по седмици"
          />
        </Section>
      </div>

      {/* Queries */}
      <Section
        title="Какво търсят хората, когато намират сайта"
        hint="Думите, които хората са написали в Google, преди да видят сайта. Подредени по брой посещения."
      >
        {data.queries.length === 0 ? (
          <p className="text-sm text-neutral-500">Все още няма данни.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-neutral-200 text-left text-neutral-500">
                  <th className="py-2 pr-4 font-medium">Търсене в Google</th>
                  <th className="py-2 pr-4 text-right font-medium">Посещения</th>
                  <th className="py-2 pr-4 text-right font-medium">Показвания</th>
                  <th className="py-2 text-right font-medium">Място</th>
                </tr>
              </thead>
              <tbody>
                {data.queries.map((q) => (
                  <tr key={q.query} className="border-b border-neutral-100">
                    <td className="py-2 pr-4 text-neutral-900">{q.query}</td>
                    <td className="py-2 pr-4 text-right tabular-nums">{num.format(q.clicks)}</td>
                    <td className="py-2 pr-4 text-right tabular-nums text-neutral-600">{num.format(q.impressions)}</td>
                    <td className="py-2 text-right">
                      <span className="mr-2 tabular-nums text-neutral-600">{dec.format(q.position)}</span>
                      <PositionBadge position={q.position} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>

      <div className="grid gap-4 lg:grid-cols-3">
        {/* Pages */}
        <div className="lg:col-span-2">
          <Section title="Най-посещавани страници" hint="Кои страници от сайта хората отварят от Google.">
            {data.pages.length === 0 ? (
              <p className="text-sm text-neutral-500">Все още няма данни.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-neutral-200 text-left text-neutral-500">
                      <th className="py-2 pr-4 font-medium">Страница</th>
                      <th className="py-2 pr-4 text-right font-medium">Посещения</th>
                      <th className="py-2 text-right font-medium">Показвания</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.pages.map((p) => (
                      <tr key={p.path} className="border-b border-neutral-100">
                        <td className="py-2 pr-4">
                          <a
                            href={p.path}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-neutral-900 hover:text-primary-700"
                          >
                            {names[p.path] ?? p.path}
                          </a>
                        </td>
                        <td className="py-2 pr-4 text-right tabular-nums">{num.format(p.clicks)}</td>
                        <td className="py-2 text-right tabular-nums text-neutral-600">{num.format(p.impressions)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Section>
        </div>

        {/* Devices */}
        <Section title="От какво разглеждат" hint="Дял на посещенията по вид устройство.">
          <ul className="space-y-4">
            {data.devices
              .slice()
              .sort((a, b) => b.clicks - a.clicks)
              .map((d) => {
                const share = totalDeviceClicks ? d.clicks / totalDeviceClicks : 0;
                return (
                  <li key={d.device}>
                    <div className="flex justify-between text-sm">
                      <span className="text-neutral-700">{DEVICE_NAMES[d.device] ?? d.device}</span>
                      <span className="font-medium tabular-nums text-neutral-900">{pct.format(share)}</span>
                    </div>
                    <div className="mt-1 h-2 rounded-full bg-primary-100">
                      <div className="h-2 rounded-full bg-[#e67300]" style={{ width: `${share * 100}%` }} />
                    </div>
                  </li>
                );
              })}
          </ul>
        </Section>
      </div>

      {/* Opportunities */}
      {data.opportunities.length > 0 && (
        <Section
          title="Възможности за повече посещения"
          hint="Тук Google показва сайта на първата страница, но никой не кликва. Често помага по-ясно заглавие и описание на страницата, които отговарят точно на търсенето."
        >
          <ul className="space-y-3 text-sm">
            {data.opportunities.map((o) => (
              <li key={`${o.query}|${o.path}`} className="rounded-lg bg-neutral-50 p-3">
                Търсене <strong>„{o.query}“</strong> – сайтът е показан {num.format(o.impressions)} пъти на{" "}
                {dec.format(o.position)} място, но без посещения. Страница:{" "}
                <a href={o.path} target="_blank" rel="noopener noreferrer" className="text-primary-700 hover:underline">
                  {names[o.path] ?? o.path}
                </a>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {/* Glossary */}
      <Section title="Какво означават думите тук">
        <dl className="grid gap-4 text-sm sm:grid-cols-2">
          <div>
            <dt className="font-medium text-neutral-900">Показване</dt>
            <dd className="text-neutral-600">
              Сайтът се е появил в резултатите, когато някой е търсил в Google. Човекът може и да не го е забелязал.
            </dd>
          </div>
          <div>
            <dt className="font-medium text-neutral-900">Посещение (клик)</dt>
            <dd className="text-neutral-600">Някой е кликнал на сайта в резултатите на Google и е влязъл в него.</dd>
          </div>
          <div>
            <dt className="font-medium text-neutral-900">Място</dt>
            <dd className="text-neutral-600">
              На кое място в резултатите е сайтът. 1 е най-горе. Места от 1 до 10 са първата страница – там кликват
              почти всички.
            </dd>
          </div>
          <div>
            <dt className="font-medium text-neutral-900">Откъде са данните</dt>
            <dd className="text-neutral-600">
              От Google Search Console. Тук се броят само хората, дошли от търсене в Google – не и тези от Facebook или
              директно въвели адреса.
            </dd>
          </div>
        </dl>
      </Section>

      <p className="text-xs text-neutral-400">
        Данните се обновяват на всеки час. Последно взети: {new Date(data.fetchedAt).toLocaleString("bg-BG", { timeZone: "Europe/Sofia" })}.
      </p>
    </div>
  );
}
