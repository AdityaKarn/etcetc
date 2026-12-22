import { createHash } from "node:crypto";
import { after } from "next/server";
import { emailConfirmationOnce, settle } from "@/lib/bookings";
import { webhookSignatureOk, type RazorpayPayment } from "@/lib/razorpay";
import { serviceDb } from "@/lib/supabase/service";

type Payload = {
  event: string;
  payload: {
    payment?: { entity: RazorpayPayment };
    refund?: { entity: { id: string; payment_id: string; status: string } };
  };
};

/**
 * Razorpay may send the same event more than once, late, or out of order. Each event id is
 * handled once, and every database function underneath is safe to repeat as well.
 */
export async function POST(req: Request) {
  const raw = await req.text();
  if (!webhookSignatureOk(raw, req.headers.get("x-razorpay-signature") ?? "")) {
    return Response.json({ error: "Bad signature" }, { status: 401 });
  }
  const { event, payload } = JSON.parse(raw) as Payload;
  const id = req.headers.get("x-razorpay-event-id") ?? createHash("sha256").update(raw).digest("hex");
  const db = serviceDb();

  const { data: isNew, error } = await db.rpc("begin_webhook", { p_id: id, p_type: event });
  if (error) return Response.json({ error: "Try again" }, { status: 500 });
  if (!isNew) return Response.json({ ok: true, repeat: true });

  const run = async (fn: string, args: Record<string, unknown>) => {
    const r = await db.rpc(fn, args);
    if (r.error) throw new Error(r.error.message);
  };
  try {
    const payment = payload.payment?.entity;
    const refund = payload.refund?.entity;
    if (payment && ["payment.captured", "order.paid", "payment.authorized"].includes(event)) {
      const { outcome, bookingId } = await settle(payment);
      if (bookingId && (outcome === "confirmed" || outcome === "already_confirmed")) after(() => emailConfirmationOnce(bookingId));
    } else if (payment?.order_id && event === "payment.failed") {
      await run("record_payment_failure", { p_order_id: payment.order_id, p_reason: payment.error_description ?? "Payment failed" });
    } else if (refund && (event === "refund.processed" || event === "refund.created")) {
      await run("record_refund", { p_payment_id: refund.payment_id, p_refund_id: refund.id, p_done: event === "refund.processed" });
    } else if (refund && event === "refund.failed") {
      await run("record_refund_failure", { p_payment_id: refund.payment_id, p_reason: "Razorpay could not complete the refund" });
    }
    await db.from("webhook_events").update({ processed_at: new Date().toISOString() }).eq("id", id);
    return Response.json({ ok: true });
  } catch (e) {
    // Not marked as handled, so Razorpay's next attempt will run it again.
    console.error("Webhook failed", event, e instanceof Error ? e.message : e);
    return Response.json({ error: "Try again" }, { status: 500 });
  }
}
