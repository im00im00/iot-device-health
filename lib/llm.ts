// Calls a foundation model through Databricks AI Gateway (Unity Gateway).
// The model has a Unity Catalog name, like a table: system.ai.<model>.
const MODEL = "system.ai.llama-4-maverick";

type ResponseOutput = { content?: { type: string; text?: string }[] }[];

export async function askModel(instructions: string, question: string): Promise<string> {
  const host = process.env.DATABRICKS_HOST?.replace(/\/$/, "");
  const token = process.env.DATABRICKS_TOKEN;
  if (!host || !token) throw new Error("DATABRICKS_HOST or DATABRICKS_TOKEN is not set");

  const res = await fetch(`${host}/ai-gateway/mlflow/v1/responses`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({
      model: MODEL,
      max_output_tokens: 200,
      temperature: 0.3, // low = factual and consistent, not creative
      input: [
        { role: "system", content: [{ type: "input_text", text: instructions }] },
        { role: "user", content: [{ type: "input_text", text: question }] },
      ],
    }),
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) {
    throw new Error(`Model call failed: HTTP ${res.status} ${(await res.text()).slice(0, 300)}`);
  }

  // Answer shape: output[] -> content[] -> { type: "output_text", text }
  const data = (await res.json()) as { output?: ResponseOutput };
  const text = (data.output ?? [])
    .flatMap((o) => o.content ?? [])
    .filter((c) => c.type === "output_text")
    .map((c) => c.text ?? "")
    .join("")
    .trim();
  if (!text) throw new Error("Model returned no text");
  return text;
}
