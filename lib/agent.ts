import { pool } from "@/lib/db";
import { askModel } from "@/lib/llm";
import { getAlerts, getDevices, type Alert, type Device } from "@/lib/queries";

const INSTRUCTIONS = `You write short alert messages from an IoT monitoring service to a customer's facilities team.
Rules:
- 2 or 3 sentences, plain English, no greeting, no sign-off.
- Say what happened, why it matters, and one concrete next step.
- Use only the facts given. Do not invent causes, names or numbers.
- Use the device name, never the technical ID.`;

// Skip an alert if it already has a draft waiting, or one approved in the last 24 hours.
// A rejected draft does not count, so the agent can try again.
const OPEN_DRAFTS_SQL = `
  SELECT dev_eui, kind FROM alert_drafts
  WHERE status = 'draft'
     OR (status = 'approved' AND created_at > now() - interval '24 hours')`;

const INSERT_SQL = `
  INSERT INTO alert_drafts (dev_eui, kind, message)
  VALUES ($1, $2, $3)`;

export async function runAgent(): Promise<number> {
  // 1. Look: current alerts, device details, drafts that already exist
  const [alerts, devices, open] = await Promise.all([
    getAlerts(),
    getDevices(),
    pool.query(OPEN_DRAFTS_SQL),
  ]);
  const deviceByEui = new Map(devices.map((d) => [d.dev_eui, d]));
  const done = new Set(open.rows.map((r) => `${r.dev_eui}:${r.kind}`));
  const todo = alerts.filter((a) => !done.has(`${a.dev_eui}:${a.kind}`));

  // 2. Think: one model call per new alert, all at the same time
  // 3. Act: save each answer as a draft. A person approves it on the page.
  await Promise.all(
    todo.map(async (alert) => {
      const device = deviceByEui.get(alert.dev_eui);
      if (!device) return;
      const message = await askModel(INSTRUCTIONS, facts(alert, device));
      await pool.query(INSERT_SQL, [alert.dev_eui, alert.kind, message]);
    }),
  );
  return todo.length;
}

// The facts the model is allowed to use, as plain text.
function facts(a: Alert, d: Device): string {
  const lines = [
    `Customer: ${d.customer}`,
    `Device: ${d.name} (${d.type.replace("_", " ")})`,
  ];
  const at = a.at.toLocaleString("en-GB", { timeZone: "Europe/Amsterdam", dateStyle: "medium", timeStyle: "short" });
  const hours = Math.round((Date.now() - a.at.getTime()) / 3_600_000);

  switch (a.kind) {
    case "offline":
      lines.push(`Problem: no data received for ${hours} hours. Last message: ${at} (Amsterdam time).`);
      break;
    case "battery":
      lines.push(`Problem: battery at ${a.value} V, below the 3.3 V warning level. Measured: ${at}.`);
      break;
    case "temperature":
      lines.push(
        `Problem: temperature ${a.value} °C at ${at}. Normal range for this device: ${a.temp_low} to ${a.temp_high} °C.`,
        `${a.count} readings were out of range in the last 6 hours.`,
      );
      break;
  }
  return lines.join("\n");
}
