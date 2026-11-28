import { pool } from "@/lib/db";
import { connection } from "next/server";

export async function GET() {
  await connection();
  const { rows } = await pool.query(
    "SELECT * FROM uplinks ORDER BY received_at DESC LIMIT 50"
  );
  return Response.json(rows);
}