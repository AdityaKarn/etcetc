import { after } from "next/server";
import { z } from "zod";
import { emailConfirmationOnce, settle } from "@/lib/bookings";
import { checkoutSignatureOk, fetchPayment } from "@/lib/razorpay";
import { withinLimit } from "@/lib/request";

const body = z.object({
  razorpay_order_id: z.string().max(100),
  razorpay_payment_id: z.string().max(100),
  razorpay_signature: z.string().max(200),
});

/** The browser says it paid. Check the signature, then ask Razorpay itself. */
export async function POST(req: Request) {
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Bad request" }, { status: 400 });
  const p = parsed.data;
  if (!checkoutSignatureOk(p.razorpay_order_id, p.razorpay_payment_id, p.razorpay_signature)) {
    return Response.json({ error: "Signature did not match" }, { status: 400 });
  }
  if (!(await withinLimit(req, "verify", 60, 600))) return Response.json({ error: "Too many requests" }, { status: 429 });
  try {
    const payment = await fetchPayment(p.razorpay_payment_id);
    if (payment.order_id !== p.razorpay_order_id) return Response.json({ error: "Order did not match" }, { status: 400 });
    const { outcome, bookingId } = await settle(payment);
    if (bookingId && (outcome === "confirmed" || outcome === "already_confirmed")) {
      after(() => emailConfirmationOnce(bookingId));
    }
    return Response.json({ outcome });
  } catch (e) {
    // The webhook will finish the job. The booking page keeps checking until it does.
    console.error("Verify failed", e instanceof Error ? e.message : e);
    return Response.json({ outcome: "processing" }, { status: 202 });
  }
}
