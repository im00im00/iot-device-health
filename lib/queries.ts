import { pool } from "@/lib/db";

// pg returns Postgres `numeric` as a string (to keep full precision).
// The page only needs normal JS numbers, so convert here once.
const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));

export type Device = {
  dev_eui: string;
  name: string;
  customer: string;
  type: string;
  last_seen: Date | null;
  temperature: number | null;
  battery: number | null;
  temp_low: number | null;
  temp_high: number | null;
};

export type Alert = {
  kind: "offline" | "battery" | "temperature";
  dev_eui: string;
  at: Date;
  value: number | null;
  temp_low?: number | null;
  temp_high?: number | null;
  count?: number;
};

// Exercise 8: one row per device = info + latest reading + normal range
const DEVICES_SQL = `
  SELECT d.dev_eui, d.name, d.customer, d.type,
         l.received_at AS last_seen, l.temperature, l.battery,
         b.temp_low, b.temp_high
  FROM devices AS d
  LEFT JOIN (
    SELECT DISTINCT ON (dev_eui) dev_eui, received_at, temperature, battery
    FROM uplinks
    ORDER BY dev_eui, received_at DESC
  ) AS l ON l.dev_eui = d.dev_eui
  LEFT JOIN device_baselines AS b ON b.dev_eui = d.dev_eui
  ORDER BY d.name`;

// Exercise 9: no message for too long. Water meters report about once a day,
// so they get 25 hours; everything else gets 2 hours.
const OFFLINE_SQL = `
  SELECT u.dev_eui, max(u.received_at) AS last_seen
  FROM uplinks AS u
  JOIN devices AS d ON d.dev_eui = u.dev_eui
  GROUP BY u.dev_eui, d.type
  HAVING max(u.received_at) < now() - (CASE WHEN d.type = 'water_meter' THEN interval '25 hours' ELSE interval '2 hours' END)`;

// Exercise 6: latest battery reading below 3.3 V
const BATTERY_SQL = `
  SELECT * FROM (
    SELECT DISTINCT ON (dev_eui) dev_eui, received_at, battery
    FROM uplinks
    ORDER BY dev_eui, received_at DESC
  ) AS latest
  WHERE battery < 3.3`;

// Exercise 7: readings in the last 6 hours outside the device's own range
const TEMPERATURE_SQL = `
  SELECT u.dev_eui, u.received_at, u.temperature, b.temp_low, b.temp_high
  FROM uplinks AS u
  JOIN device_baselines AS b ON u.dev_eui = b.dev_eui
  WHERE u.received_at > now() - interval '6 hours'
    AND u.temperature NOT BETWEEN b.temp_low AND b.temp_high
  ORDER BY u.received_at DESC`;

export async function getDevices(): Promise<Device[]> {
  const { rows } = await pool.query(DEVICES_SQL);
  return rows.map((r) => ({
    ...r,
    temperature: num(r.temperature),
    battery: num(r.battery),
    temp_low: num(r.temp_low),
    temp_high: num(r.temp_high),
  }));
}

export async function getAlerts(): Promise<Alert[]> {
  // The three queries don't depend on each other, so run them at the same time.
  const [offline, battery, temperature] = await Promise.all([
    pool.query(OFFLINE_SQL),
    pool.query(BATTERY_SQL),
    pool.query(TEMPERATURE_SQL),
  ]);

  const alerts: Alert[] = [];

  for (const r of offline.rows) {
    alerts.push({ kind: "offline", dev_eui: r.dev_eui, at: r.last_seen, value: null });
  }
  for (const r of battery.rows) {
    alerts.push({ kind: "battery", dev_eui: r.dev_eui, at: r.received_at, value: num(r.battery) });
  }

  // One device can have many out-of-range readings. Show one alert per device:
  // the newest reading (rows are sorted newest first) plus how many there were.
  const tempByDevice = new Map<string, Alert>();
  for (const r of temperature.rows) {
    const existing = tempByDevice.get(r.dev_eui);
    if (existing) {
      existing.count = (existing.count ?? 1) + 1;
    } else {
      tempByDevice.set(r.dev_eui, {
        kind: "temperature",
        dev_eui: r.dev_eui,
        at: r.received_at,
        value: num(r.temperature),
        temp_low: num(r.temp_low),
        temp_high: num(r.temp_high),
        count: 1,
      });
    }
  }
  alerts.push(...tempByDevice.values());

  return alerts;
}

export type Draft = {
  id: string; // bigint comes back as a string
  dev_eui: string;
  name: string;
  kind: Alert["kind"];
  message: string;
  status: "draft" | "approved" | "rejected";
  created_at: Date;
  decided_at: Date | null;
};

// Newest drafts first, with the device name for the page
const DRAFTS_SQL = `
  SELECT a.id, a.dev_eui, d.name, a.kind, a.message, a.status, a.created_at, a.decided_at
  FROM alert_drafts AS a
  JOIN devices AS d ON d.dev_eui = a.dev_eui
  ORDER BY a.created_at DESC
  LIMIT 20`;

export async function getDrafts(): Promise<Draft[]> {
  const { rows } = await pool.query(DRAFTS_SQL);
  return rows;
}
