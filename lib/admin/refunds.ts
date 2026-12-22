import "server-only";
import { refundPayment } from "@/lib/razorpay";
import { serviceDb } from "@/lib/supabase/service";

type Owed = { id: string; provider_payment_id: string; amount: number; refund_reference: string | null };

/** Callers must have checked that this is an admin. */
export async function refundOne(p: Owed) {
  // A fresh key only when an earlier refund came back as failed, so a double click never pays twice.
  const refund = await refundPayment(p.provider_payment_id, p.amount, p.refund_reference);
  if (refund.status === "failed") throw new Error("Razorpay could not make this refund.");
  const { error } = await serviceDb().rpc("record_refund", {
    p_payment_id: p.provider_payment_id, p_refund_id: refund.id, p_done: refund.status === "processed",
  });
  if (error) throw new Error(error.message);
}

export async function refundAllFor(eventId: string) {
  const { data } = await serviceDb().from("payments")
    .select("id, provider_payment_id, amount, refund_reference, bookings!inner(event_id)")
    .eq("bookings.event_id", eventId).eq("provider", "razorpay").eq("payment_status", "refund_due");
  let sent = 0, failed = 0;
  for (const p of (data ?? []) as unknown as Owed[]) {
    try { await refundOne(p); sent++; } catch (e) { failed++; console.error("Refund failed", p.id, e instanceof Error ? e.message : e); }
  }
  return { sent, failed };
}
