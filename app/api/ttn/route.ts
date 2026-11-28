import { pool } from "@/lib/db";
import { connection } from "next/server";

export async function POST(req: Request) {
  await connection();

  // Only accept requests that carry the right secret
  if (req.headers.get("x-webhook-secret") !== process.env.WEBHOOK_SECRET) {
    return new Response("unauthorized", { status: 401 });
  }

  const body = await req.json();
  const up = body.uplink_message;
  if (!up) return new Response("ignored"); // not an uplink, skip

  const d = up.decoded_payload ?? {};
  await pool.query(
    `INSERT INTO uplinks (dev_eui, received_at, f_cnt, battery, rssi, temperature, payload)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     ON CONFLICT (dev_eui, received_at) DO NOTHING`,
    [
      body.end_device_ids.dev_eui,
      body.received_at,
      up.f_cnt ?? null,
      d.battery ?? null,
      up.rx_metadata?.[0]?.rssi ?? null,
      d.temperature ?? null,
      d,
    ]
  );
  return new Response("ok");
}