import { Pool } from "pg";
import { connection } from "next/server";

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

export async function GET() {
  await connection();
  const { rows } = await pool.query(
    "SELECT * FROM uplinks ORDER BY received_at DESC LIMIT 50"
  );
  return Response.json(rows);
}