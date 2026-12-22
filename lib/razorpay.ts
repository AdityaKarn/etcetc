import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { env } from "@/lib/env";

export type RazorpayPayment = {
  id: string;
  order_id: string | null;
  amount: number;
  currency: string;
  status: "created" | "authorized" | "captured" | "refunded" | "failed";
  error_description?: string | null;
};

async function call<T>(path: string, body?: unknown, headers: Record<string, string> = {}): Promise<T> {
  const res = await fetch(env.razorpayApi + path, {
    method: body ? "POST" : "GET",
    headers: {
      Authorization: "Basic " + Buffer.from(`${env.razorpayKeyId}:${env.razorpayKeySecret}`).toString("base64"),
      "Content-Type": "application/json",
      ...headers,
    },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
  });
  const json = await res.json().catch(() => null);
  if (!res.ok) throw new Error(`Razorpay ${res.status}: ${json?.error?.description ?? "no details"}`);
  return json as T;
}

export const createOrder = (amount: number, receipt: string, notes: Record<string, string>) =>
  call<{ id: string }>("/orders", { amount, currency: "INR", receipt, notes });
export const fetchPayment = (id: string) => call<RazorpayPayment>(`/payments/${encodeURIComponent(id)}`);
export const capturePayment = (p: RazorpayPayment) =>
  call<RazorpayPayment>(`/payments/${encodeURIComponent(p.id)}/capture`, { amount: p.amount, currency: p.currency });
export const refundPayment = (id: string, amount: number, previousRefund: string | null) =>
  call<{ id: string; status: "pending" | "processed" | "failed" }>(
    `/payments/${encodeURIComponent(id)}/refund`,
    { amount, speed: "normal" },
    // Pressing the button twice cannot refund twice.
    { "X-Refund-Idempotency": `refund-${id}${previousRefund ? `-after-${previousRefund}` : ""}`.replace(/[^\w-]/g, "") },
  );

function sameSignature(message: string, secret: string, given: string) {
  if (!secret) return false;
  const expected = Buffer.from(createHmac("sha256", secret).update(message).digest("hex"));
  const actual = Buffer.from(given);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}
export const checkoutSignatureOk = (orderId: string, paymentId: string, signature: string) =>
  sameSignature(`${orderId}|${paymentId}`, env.razorpayKeySecret, signature);
export const webhookSignatureOk = (rawBody: string, signature: string) =>
  sameSignature(rawBody, env.razorpayWebhookSecret, signature);
