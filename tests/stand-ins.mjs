// Stand-in Razorpay and Resend for the browser tests. Nothing here talks to the outside world.
import { createHmac, randomBytes } from "node:crypto";
import http from "node:http";

export const KEY_SECRET = "local_secret", WEBHOOK_SECRET = "local_webhook_secret";
export const orders = new Map(), payments = new Map(), emails = [], refunds = new Map();
const id = (p) => p + randomBytes(7).toString("hex");
export const sign = (s, secret) => createHmac("sha256", secret).update(s).digest("hex");

export function pay(orderId, status = "captured") {
  const o = orders.get(orderId);
  const p = { id: id("pay_"), order_id: orderId, amount: o.amount, currency: "INR", status };
  payments.set(p.id, p);
  return p;
}
export function webhook(base, event, entity, kind = "payment", eventId = id("evt_"), secret = WEBHOOK_SECRET) {
  const body = JSON.stringify({ event, payload: { [kind]: { entity } } });
  return fetch(base + "/api/webhooks/razorpay", { method: "POST", body, headers: { "content-type": "application/json", "x-razorpay-signature": sign(body, secret), "x-razorpay-event-id": eventId } });
}

export function start(port = 4010) {
  const server = http.createServer(async (req, res) => {
    let raw = ""; for await (const c of req) raw += c;
    const body = raw ? JSON.parse(raw) : {};
    const send = (s, j) => { res.writeHead(s, { "content-type": "application/json" }); res.end(JSON.stringify(j)); };
    if (req.url === "/resend/emails") { emails.push({ ...body, key: req.headers["idempotency-key"] }); return send(200, { id: id("em_") }); }
    if (req.url === "/v1/orders") { const o = { id: id("order_"), ...body }; orders.set(o.id, o); return send(200, o); }
    const m = req.url.match(/^\/v1\/payments\/(\w+)(\/\w+)?$/), p = m && payments.get(m[1]);
    if (!p) return send(404, { error: { description: "not found" } });
    if (!m[2]) return send(200, p);
    if (m[2] === "/capture") { p.status = "captured"; return send(200, p); }
    if (m[2] === "/refund") {
      const key = req.headers["x-refund-idempotency"];
      if (!refunds.has(key)) refunds.set(key, { id: id("rfnd_"), payment_id: p.id, amount: body.amount, status: "processed" });
      return send(200, refunds.get(key));
    }
    send(404, {});
  });
  return new Promise((r) => server.listen(port, "127.0.0.1", () => r(server)));
}
