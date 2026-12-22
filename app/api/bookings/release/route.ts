import { z } from "zod";
import { refreshPublicPages } from "@/lib/bookings";
import { serviceDb } from "@/lib/supabase/service";

/** The visitor closed the checkout. Give the seats back without waiting for the hold to run out. */
export async function POST(req: Request) {
  const parsed = z.object({ token: z.uuid() }).safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Bad request" }, { status: 400 });
  await serviceDb().rpc("release_booking", { p_token: parsed.data.token });
  refreshPublicPages();
  return Response.json({ ok: true });
}
