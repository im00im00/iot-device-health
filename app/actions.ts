"use server";

import { refresh } from "next/cache";
import { pool } from "@/lib/db";
import { runAgent } from "@/lib/agent";

// Button "Run agent". Returns a short message for the button to show.
export async function runAgentAction(): Promise<string> {
  try {
    const n = await runAgent();
    refresh(); // re-render the page so the new drafts appear
    return n === 0 ? "Nothing new to draft." : `Drafted ${n} message${n === 1 ? "" : "s"}.`;
  } catch (e) {
    console.error(e);
    return "The agent failed. Check the server log.";
  }
}

// Buttons "Approve" / "Reject". Only a draft can be decided, and only once.
export async function decideDraft(formData: FormData) {
  const id = String(formData.get("id"));
  const status = formData.get("status");
  if (status !== "approved" && status !== "rejected") return;

  await pool.query(
    `UPDATE alert_drafts SET status = $1, decided_at = now()
     WHERE id = $2 AND status = 'draft'`,
    [status, id],
  );
  refresh();
}
