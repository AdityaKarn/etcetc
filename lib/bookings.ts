import "server-only";
import { revalidateTag } from "next/cache";
import { sendConfirmation } from "@/lib/email";
import { capturePayment, fetchPayment, type RazorpayPayment } from "@/lib/razorpay";
import { PUBLIC_TAG } from "@/lib/supabase/public";
import { serviceDb } from "@/lib/supabase/service";

export type Outcome =
  | "confirmed" | "already_confirmed" | "already_recorded" | "needs_refund" | "duplicate_payment" | "unknown_order" | "not_paid";

/** Seat counts changed, so the next visitor should see fresh ones. */
export const refreshPublicPages = () => revalidateTag(PUBLIC_TAG, { expire: 0 });

/** Turns a payment Razorpay vouches for into a booking. Safe to call repeatedly. */
export async function settle(payment: RazorpayPayment): Promise<{ outcome: Outcome; bookingId: string | null }> {
  if (!payment.order_id) return { outcome: "unknown_order", bookingId: null };
  if (payment.status === "authorized") {
    try {
      payment = await capturePayment(payment);
    } catch (error) {
      // Razorpay may have captured it a moment before we asked.
      payment = await fetchPayment(payment.id);
      if (payment.status !== "captured") throw error;
    }
  }
  if (payment.status !== "captured") return { outcome: "not_paid", bookingId: null };

  const { data, error } = await serviceDb()
    .rpc("confirm_payment", {
      p_order_id: payment.order_id, p_payment_id: payment.id, p_amount: payment.amount, p_currency: payment.currency,
    })
    .single<{ outcome: Outcome; booking_id: string | null }>();
  if (error) throw new Error(error.message);
  refreshPublicPages();
  return { outcome: data.outcome, bookingId: data.booking_id };
}

/** Sends the confirmation once, however many times it is asked to. */
export async function emailConfirmationOnce(bookingId: string) {
  const db = serviceDb();
  const { data: mine } = await db.rpc("claim_confirmation_email", { p_booking: bookingId });
  if (!mine) return;
  try {
    const sent = await sendConfirmation(bookingId);
    await db.from("bookings").update(
      sent ? { confirmation_email_sent_at: new Date().toISOString() } : { confirmation_email_claimed_at: null },
    ).eq("id", bookingId);
  } catch (error) {
    console.error("Confirmation email failed", bookingId, error instanceof Error ? error.message : error);
    await db.from("bookings").update({ confirmation_email_claimed_at: null }).eq("id", bookingId);
  }
}
