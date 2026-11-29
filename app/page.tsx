import { Suspense } from "react";
import { connection } from "next/server";
import { getAlerts, getDevices, getDrafts, type Alert, type Device, type Draft } from "@/lib/queries";
import { decideDraft } from "@/app/actions";
import { AgentButton } from "@/app/agent-button";

export default function Home() {
  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-10">
      <h1 className="text-2xl font-semibold tracking-tight">IoT Device Health</h1>
      <p className="mt-1 text-sm text-zinc-500">
        Readings live from Lakebase · normal ranges computed in the Lakehouse
      </p>
      <Suspense fallback={<p className="mt-8 text-sm text-zinc-500">Loading devices…</p>}>
        <Dashboard />
      </Suspense>
    </main>
  );
}

async function Dashboard() {
  await connection(); // read fresh data on every visit, never cache
  const [devices, alerts, drafts] = await Promise.all([getDevices(), getAlerts(), getDrafts()]);
  const names = new Map(devices.map((d) => [d.dev_eui, d.name]));

  return (
    <>
      <section className="mt-8">
        <h2 className="text-xs font-medium uppercase tracking-wide text-zinc-500">
          Alerts ({alerts.length})
        </h2>
        {alerts.length === 0 ? (
          <p className="mt-3 text-sm">All devices look healthy.</p>
        ) : (
          <ul className="mt-3 divide-y divide-zinc-200 rounded-lg border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
            {alerts.map((a) => (
              <li
                key={a.kind + a.dev_eui}
                className="flex flex-wrap items-baseline gap-x-3 gap-y-1 px-4 py-3"
              >
                <span aria-hidden>{ICON[a.kind]}</span>
                <span className="font-medium">{names.get(a.dev_eui) ?? a.dev_eui}</span>
                <span className="text-sm text-zinc-600 dark:text-zinc-400">{describe(a)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-10">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xs font-medium uppercase tracking-wide text-zinc-500">
            Drafts from the AI agent ({drafts.filter((d) => d.status === "draft").length} waiting)
          </h2>
          <AgentButton />
        </div>
        <p className="mt-1 text-xs text-zinc-500">
          The agent writes a message for each new alert. Nothing goes to the customer until a person approves it.
        </p>
        {drafts.length === 0 ? (
          <p className="mt-3 text-sm">No drafts yet. Click “Run agent”.</p>
        ) : (
          <ul className="mt-3 divide-y divide-zinc-200 rounded-lg border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
            {drafts.map((d) => (
              <DraftRow key={d.id} draft={d} />
            ))}
          </ul>
        )}
      </section>

      <section className="mt-10">
        <h2 className="text-xs font-medium uppercase tracking-wide text-zinc-500">
          Devices ({devices.length})
        </h2>
        <div className="mt-3 overflow-x-auto rounded-lg border border-zinc-200 dark:border-zinc-800">
          <table className="w-full text-left text-sm">
            <thead className="bg-zinc-50 text-zinc-500 dark:bg-zinc-900">
              <tr>
                <th className="px-4 py-2 font-medium">Device</th>
                <th className="px-4 py-2 font-medium">Customer</th>
                <th className="px-4 py-2 font-medium">Last seen</th>
                <th className="px-4 py-2 font-medium">Temperature</th>
                <th className="px-4 py-2 font-medium">Normal range</th>
                <th className="px-4 py-2 font-medium">Battery</th>
                <th className="px-4 py-2 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
              {devices.map((d) => (
                <DeviceRow
                  key={d.dev_eui}
                  device={d}
                  alerts={alerts.filter((a) => a.dev_eui === d.dev_eui)}
                />
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}

function DeviceRow({ device: d, alerts }: { device: Device; alerts: Alert[] }) {
  return (
    <tr className="align-top">
      <td className="px-4 py-3">
        <div className="font-medium">{d.name}</div>
        <div className="font-mono text-xs text-zinc-500">{d.dev_eui}</div>
      </td>
      <td className="px-4 py-3">{d.customer}</td>
      <td className="px-4 py-3 whitespace-nowrap">
        {d.last_seen ? (
          <>
            {time(d.last_seen)}
            <div className="text-xs text-zinc-500">{ago(d.last_seen)}</div>
          </>
        ) : (
          "never"
        )}
      </td>
      <td className="px-4 py-3 whitespace-nowrap">
        {d.temperature === null ? "–" : `${d.temperature.toFixed(1)} °C`}
      </td>
      <td className="px-4 py-3 whitespace-nowrap">
        {d.temp_low === null || d.temp_high === null
          ? "–"
          : `${d.temp_low.toFixed(2)} to ${d.temp_high.toFixed(2)} °C`}
      </td>
      <td className="px-4 py-3 whitespace-nowrap">
        {d.battery === null ? "–" : `${d.battery.toFixed(2)} V`}
      </td>
      <td className="px-4 py-3">
        <div className="flex flex-wrap gap-1">
          {alerts.length === 0 ? (
            <Badge tone="ok">OK</Badge>
          ) : (
            alerts.map((a) => (
              <Badge key={a.kind} tone="alert">
                {LABEL[a.kind]}
              </Badge>
            ))
          )}
        </div>
      </td>
    </tr>
  );
}

function DraftRow({ draft: d }: { draft: Draft }) {
  return (
    <li className="px-4 py-3">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span aria-hidden>{ICON[d.kind]}</span>
        <span className="font-medium">{d.name}</span>
        <span className="text-xs text-zinc-500">{time(d.created_at)}</span>
        <span className="ml-auto">
          {d.status === "draft" ? (
            <Badge tone="wait">Waiting for approval</Badge>
          ) : d.status === "approved" ? (
            <Badge tone="ok">Approved</Badge>
          ) : (
            <Badge tone="muted">Rejected</Badge>
          )}
        </span>
      </div>
      <p className="mt-2 text-sm leading-relaxed">{d.message}</p>
      {d.status === "draft" && (
        <form action={decideDraft} className="mt-3 flex gap-2">
          <input type="hidden" name="id" value={d.id} />
          <button
            name="status"
            value="approved"
            className="rounded-md bg-emerald-600 px-3 py-1 text-sm font-medium text-white"
          >
            Approve
          </button>
          <button
            name="status"
            value="rejected"
            className="rounded-md border border-zinc-300 px-3 py-1 text-sm font-medium dark:border-zinc-700"
          >
            Reject
          </button>
        </form>
      )}
    </li>
  );
}

const TONE = {
  ok: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300",
  alert: "bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300",
  wait: "bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300",
  muted: "bg-zinc-100 text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400",
};

function Badge({ tone, children }: { tone: keyof typeof TONE; children: React.ReactNode }) {
  const color = TONE[tone];
  return (
    <span className={`rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ${color}`}>
      {children}
    </span>
  );
}

const ICON: Record<Alert["kind"], string> = {
  offline: "📴",
  battery: "🔋",
  temperature: "🌡️",
};

const LABEL: Record<Alert["kind"], string> = {
  offline: "Offline",
  battery: "Low battery",
  temperature: "Out of range",
};

function describe(a: Alert) {
  switch (a.kind) {
    case "offline":
      return `No data for ${ago(a.at).replace(" ago", "")} · last seen ${time(a.at)}`;
    case "battery":
      return `Battery ${a.value?.toFixed(2)} V, below 3.30 V`;
    case "temperature":
      return `${a.value?.toFixed(1)} °C, normal ${a.temp_low?.toFixed(2)} to ${a.temp_high?.toFixed(2)} °C · ${a.count} readings out of range in the last 6 h`;
  }
}

// Times are stored in UTC; show them in Amsterdam time.
function time(d: Date) {
  return d.toLocaleString("en-GB", {
    timeZone: "Europe/Amsterdam",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function ago(d: Date) {
  const minutes = Math.round((Date.now() - d.getTime()) / 60000);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  return `${Math.floor(hours / 24)} d ago`;
}
