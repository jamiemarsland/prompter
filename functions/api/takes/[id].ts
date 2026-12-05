import { db, inboxFor, json, preflight, type Ctx } from "../_shared";

export async function GET(request: Request, { env, params }: Ctx) {
  const inbox = await inboxFor(request, env);
  if (inbox instanceof Response) return inbox;
  const row = await (await db(env)).prepare("SELECT * FROM takes WHERE id = ? AND inbox = ?").bind(params.id, inbox).first();
  return row ? json({ take: row }) : json({ error: "Not found" }, 404);
}

// PUT {"kept": true} — star or unstar a take.
// PUT {"short": "requested" | "working" | "done" | "failed" | null, "short_note": "..."} — ask for a short, or report on one.
export async function PUT(request: Request, { env, params }: Ctx) {
  const inbox = await inboxFor(request, env);
  if (inbox instanceof Response) return inbox;
  const body = await request.json().catch(() => ({}));
  const d = await db(env);
  if ("kept" in (body || {})) await d.prepare("UPDATE takes SET kept = ? WHERE id = ? AND inbox = ?").bind(body.kept ? 1 : 0, params.id, inbox).run();
  if ("short" in (body || {})) {
    const state = ["requested", "working", "done", "failed"].includes(body.short) ? body.short : null;
    const note = state ? String(body.short_note ?? "").trim().slice(0, 500) || null : null;
    await d.prepare("UPDATE takes SET short_state = ?, short_note = ?, short_at = ? WHERE id = ? AND inbox = ?").bind(state, note, state ? Date.now() : null, params.id, inbox).run();
  }
  return json({ ok: true });
}

export async function DELETE(request: Request, { env, params }: Ctx) {
  const inbox = await inboxFor(request, env);
  if (inbox instanceof Response) return inbox;
  await (await db(env)).prepare("DELETE FROM takes WHERE id = ? AND inbox = ?").bind(params.id, inbox).run();
  return json({ ok: true });
}

export const OPTIONS = preflight;
