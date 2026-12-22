import "server-only";
import { createHash } from "node:crypto";
import { env } from "@/lib/env";
import { serviceDb } from "@/lib/supabase/service";

export function sameOrigin(req: Request) {
  const origin = req.headers.get("origin");
  if (!origin) return false;
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  try { return new URL(origin).host === host; } catch { return false; }
}

/** The address is hashed before it is stored. */
export async function withinLimit(req: Request, name: string, limit: number, seconds: number) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "unknown";
  const key = `${name}:${createHash("sha256").update(ip + env.supabaseSecretKey).digest("hex").slice(0, 32)}`;
  const { data, error } = await serviceDb().rpc("hit_rate_limit", { p_key: key, p_limit: limit, p_seconds: seconds });
  if (error) throw new Error(error.message);
  return data as boolean;
}
