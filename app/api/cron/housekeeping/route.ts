import { refreshPublicPages } from "@/lib/bookings";
import { env } from "@/lib/env";
import { serviceDb } from "@/lib/supabase/service";

/** A daily backstop for the five-minute job inside the database. */
export async function GET(req: Request) {
  if (!env.cronSecret || req.headers.get("authorization") !== `Bearer ${env.cronSecret}`) {
    return new Response("Not allowed", { status: 401 });
  }
  const { data, error } = await serviceDb().rpc("run_housekeeping");
  if (error) return Response.json({ error: error.message }, { status: 500 });
  refreshPublicPages();
  return Response.json(data);
}
