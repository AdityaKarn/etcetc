"use server";
import { freshen, say, type FormState } from "@/lib/admin/util";
import { refundOne } from "@/lib/admin/refunds";
import { requireAdmin } from "@/lib/auth";
import { emailConfirmationOnce } from "@/lib/bookings";
import { sendConfirmation } from "@/lib/email";
import { serviceDb } from "@/lib/supabase/service";
import { sessionDb } from "@/lib/supabase/session";

async function run(fn: string, args: Record<string, unknown>, ok: string): Promise<FormState> {
  await requireAdmin();
  const { error } = await (await sessionDb()).rpc(fn, args);
  if (error) return { error: say(error.message) };
  freshen();
  return { ok };
}
const text = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

export async function cancelBooking(id: string, _: FormState, f: FormData): Promise<FormState> {
  const reason = text(f, "reason");
  if (!reason) return { error: "Say why, so you remember later." };
  return run("admin_cancel_booking", { p_booking: id, p_reason: reason }, "Cancelled, and the seats are free again.");
}
export async function reconcile(id: string, _: FormState, f: FormData): Promise<FormState> {
  const r = await run("admin_reconcile_payment", { p_booking: id, p_reference: text(f, "reference"), p_note: text(f, "note") }, "Payment recorded and booking confirmed.");
  if (r?.ok) await emailConfirmationOnce(id);
  return r;
}
export async function honourLate(id: string): Promise<FormState> {
  const r = await run("admin_honour_late_payment", { p_booking: id }, "Booking confirmed.");
  if (r?.ok) await emailConfirmationOnce(id);
  return r;
}
export async function manualRefund(id: string, _: FormState, f: FormData): Promise<FormState> {
  return run("admin_record_manual_refund", { p_booking: id, p_reference: text(f, "reference") }, "Refund recorded.");
}
export async function annotate(id: string, _: FormState, f: FormData): Promise<FormState> {
  return run("admin_annotate_booking", { p_booking: id, p_flag: f.get("flag") === "on", p_notes: text(f, "notes") }, "Saved.");
}
export async function refundThroughRazorpay(paymentId: string): Promise<FormState> {
  await requireAdmin();
  const { data } = await (await sessionDb()).from("payments").select("id, provider_payment_id, amount, refund_reference")
    .eq("id", paymentId).eq("provider", "razorpay").eq("payment_status", "refund_due").maybeSingle();
  if (!data) return { error: "There's nothing to refund on that payment." };
  try {
    await refundOne(data);
    return { ok: "Refund sent to Razorpay." };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "The refund didn't go through." };
  }
}
export async function resendConfirmation(id: string): Promise<FormState> {
  await requireAdmin();
  try {
    if (!(await sendConfirmation(id, `-${Date.now()}`))) return { error: "Not sent. Either email isn't set up yet or the booking isn't confirmed." };
    await serviceDb().from("bookings").update({ confirmation_email_sent_at: new Date().toISOString() }).eq("id", id);
    return { ok: "Sent." };
  } catch {
    return { error: "The email service refused it. Check the address, then try again." };
  }
}
