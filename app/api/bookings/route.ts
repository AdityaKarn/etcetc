import { z } from "zod";
import { refreshPublicPages } from "@/lib/bookings";
import { explain } from "@/lib/booking-errors";
import { canTakeBookings, env } from "@/lib/env";
import { screeningNo } from "@/lib/format";
import { createOrder } from "@/lib/razorpay";
import { sameOrigin, withinLimit } from "@/lib/request";
import { serviceDb } from "@/lib/supabase/service";

const body = z.object({
  event: z.string().max(100),
  seats: z.number().int().min(1).max(50),
  name: z.string().trim().min(1, "Tell us your name.").max(100),
  email: z.email("That email address doesn't look right.").max(200),
  phone: z.string().trim().regex(/^\+?[\d ()-]{8,18}$/, "That phone number doesn't look right."),
  notes: z.string().trim().max(300, "Keep the note under 300 characters.").default(""),
});

const no = (error: string, status: number, field?: string) => Response.json({ error, field }, { status });

/** Step one: hold the seats and open a Razorpay order. Nothing is confirmed here. */
export async function POST(req: Request) {
  if (!canTakeBookings) return no("Online booking isn't switched on yet. Write to us and we'll sort you out.", 503);
  if (!sameOrigin(req)) return no("Please book from our website.", 403);
  if (!(await withinLimit(req, "book", 15, 600))) return no("That's a lot of tries. Wait ten minutes and have another go.", 429);

  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return no(issue.message, 400, String(issue.path[0] ?? ""));
  }
  const input = parsed.data;
  const db = serviceDb();
  const { data: hold, error } = await db
    .rpc("create_booking_hold", {
      p_event_slug: input.event, p_name: input.name, p_email: input.email, p_phone: input.phone,
      p_seats: input.seats, p_notes: input.notes, p_hold_minutes: env.holdMinutes,
    })
    .single<{ booking_id: string; access_token: string; amount: number; expires_at: string; film_title: string; screening_number: number }>();
  if (error) {
    const message = explain(error.message, error.details);
    if (!message) console.error("Hold failed", error.message);
    return no(message ?? "Something went wrong on our side. Please try again.", message ? 409 : 500);
  }

  try {
    const order = await createOrder(hold.amount, hold.booking_id, { booking_id: hold.booking_id, screening: input.event });
    const { error: orderError } = await db.rpc("attach_payment_order", { p_booking: hold.booking_id, p_order_id: order.id });
    if (orderError) throw new Error(orderError.message);
    refreshPublicPages();
    return Response.json({
      token: hold.access_token, orderId: order.id, keyId: env.razorpayKeyId, amount: hold.amount, expiresAt: hold.expires_at,
      description: `Screening ${screeningNo(hold.screening_number)}: ${hold.film_title}`,
    });
  } catch (e) {
    console.error("Order failed", e instanceof Error ? e.message : e);
    await db.rpc("release_booking", { p_token: hold.access_token });
    return no("We couldn't reach the payment service, so nothing was charged. Please try again.", 502);
  }
}
