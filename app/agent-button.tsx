"use client";

import { useActionState } from "react";
import { runAgentAction } from "@/app/actions";

// A client component, because the button shows "Drafting…" while the model works.
export function AgentButton() {
  const [result, action, pending] = useActionState(runAgentAction, null);

  return (
    <form action={action} className="flex items-center gap-3">
      <button
        type="submit"
        disabled={pending}
        className="rounded-md bg-zinc-900 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900"
      >
        {pending ? "Drafting…" : "Run agent"}
      </button>
      {result && !pending && <span className="text-sm text-zinc-500">{result}</span>}
    </form>
  );
}
