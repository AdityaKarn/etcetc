"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { rupees } from "@/lib/format";

type RazorpayResponse = { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string };
declare global {
  interface Window { Razorpay?: new (options: Record<string, unknown>) => { open(): void } }
}

let checkout: Promise<void> | null = null;
function loadCheckout() {
  checkout ??= new Promise<void>((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.onload = () => resolve();
    s.onerror = () => { checkout = null; s.remove(); reject(new Error("checkout")); };
    document.head.append(s);
  });
  return checkout;
}
const post = (url: string, body: unknown) =>
  fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), keepalive: true });

type Props = {
  event: { slug: string; title: string; price: number; max: number; accent: string };
  live: boolean; holdMinutes: number; email: string;
};

export function Rsvp({ event, live, holdMinutes, email }: Props) {
  const router = useRouter();
  const [seats, setSeats] = useState(1);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState<{ text: string; field?: string } | null>(null);
  const form = useRef<HTMLFormElement>(null);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    setError(null);
    setBusy("Holding your seats…");
    try {
      const [res] = await Promise.all([
        post("/api/bookings", { event: event.slug, seats, name: f.name, email: f.email, phone: f.phone, notes: f.notes }),
        loadCheckout().catch(() => undefined),
      ]);
      const hold = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError({ text: hold.error ?? "Something went wrong. Please try again.", field: hold.field });
        setBusy("");
        if (hold.field) form.current?.querySelector<HTMLElement>(`[name="${hold.field}"]`)?.focus();
        return;
      }
      if (!window.Razorpay) {
        post("/api/bookings/release", { token: hold.token });
        setError({ text: "The payment window couldn't load, so nothing was charged. Check your connection or ad blocker and try again." });
        setBusy("");
        return;
      }
      let paid = false;
      setBusy("Waiting for your payment…");
      new window.Razorpay({
        key: hold.keyId, order_id: hold.orderId, amount: hold.amount, currency: "INR",
        name: "etc. etc.", description: hold.description,
        prefill: { name: f.name, email: f.email, contact: f.phone },
        theme: { color: event.accent },
        timeout: Math.max(60, Math.floor((new Date(hold.expiresAt).getTime() - Date.now()) / 1000)),
        handler: async (r: RazorpayResponse) => {
          paid = true;
          setBusy("Checking your payment…");
          // Whatever happens here, the booking page shows what the server decides.
          await post("/api/bookings/verify", r).catch(() => undefined);
          router.push(`/booking/${hold.token}`);
        },
        modal: {
          ondismiss: () => {
            if (paid) return;
            post("/api/bookings/release", { token: hold.token });
            setBusy("");
            setError({ text: "You closed the payment window, so we've let the seats go. Nothing is booked. If money did leave your account, write to us." });
          },
        },
      }).open();
    } catch {
      setBusy("");
      setError({ text: "We couldn't reach the server. Check your connection and try again." });
    }
  }

  const bad = (name: string) => (error?.field === name ? { "aria-invalid": true as const, "aria-describedby": "rsvp-error" } : {});
  return (
    <form ref={form} onSubmit={submit} className="ticket shadow-print [--tear:7.1rem]" aria-labelledby="rsvp-title">
      <div className="flex h-[7.1rem] items-center justify-between gap-4 bg-accent px-7 text-accent-ink">
        <h2 id="rsvp-title" className="display text-5xl">Save me a seat</h2>
        <p className="shrink-0 text-right font-bold leading-tight">{rupees(event.price)}<br /><span className="font-normal">each</span></p>
      </div>
      <div className="space-y-4 border-t-2 border-dashed border-ink px-7 pb-7 pt-6">
        <fieldset>
          <legend className="font-semibold">Seats</legend>
          <div className="mt-1.5 flex items-center">
            <button type="button" aria-label="One seat fewer" disabled={seats <= 1} onClick={() => setSeats(seats - 1)} className="size-12 border-[1.5px] border-ink text-2xl disabled:text-line">&minus;</button>
            <output aria-live="polite" className="grid h-12 w-14 place-items-center border-y-[1.5px] border-ink text-xl font-bold">{seats}</output>
            <button type="button" aria-label="One more seat" disabled={seats >= event.max} onClick={() => setSeats(seats + 1)} className="size-12 border-[1.5px] border-ink text-2xl disabled:text-line">+</button>
            {seats >= event.max && <span className="ml-3 text-sm leading-tight text-grey">That&rsquo;s the most you can book at once.</span>}
          </div>
        </fieldset>
        <Field label="Your name"><input className="field" name="name" autoComplete="name" required maxLength={100} {...bad("name")} /></Field>
        <Field label="Email" hint="Your confirmation goes here."><input className="field" name="email" type="email" autoComplete="email" inputMode="email" required maxLength={200} {...bad("email")} /></Field>
        <Field label="Phone"><input className="field" name="phone" type="tel" autoComplete="tel" inputMode="tel" required maxLength={18} {...bad("phone")} /></Field>
        <Field label="Anything we should know? (optional)" hint="Access needs, allergies, what you don't eat."><textarea className="field" name="notes" rows={2} maxLength={300} {...bad("notes")} /></Field>

        <p className="flex items-baseline justify-between border-t-2 border-dashed border-ink pt-4 text-lg">
          <span>{seats} {seats === 1 ? "seat" : "seats"} at {rupees(event.price)}</span><strong className="text-3xl">{rupees(seats * event.price)}</strong>
        </p>
        <div aria-live="assertive">{error && <p id="rsvp-error" className="border-l-4 border-[#b3261e] bg-[#f9e3e0] p-3 text-[#6d1410]">{error.text}</p>}</div>
        {live ? (
          <>
            <button className="btn w-full text-lg" disabled={!!busy}>{busy || `Pay ${rupees(seats * event.price)}`}</button>
            <p className="text-sm leading-snug text-grey">We hold your seats for {holdMinutes} minutes while you pay through Razorpay. You&rsquo;re booked once the payment is confirmed. <Link className="link" href="/fine-print">Refunds and privacy</Link></p>
          </>
        ) : (
          <p className="bg-paper p-4">Online booking isn&rsquo;t switched on yet. <a className="link" href={`mailto:${email}?subject=${encodeURIComponent("A seat for " + event.title)}`}>Write to us</a> and we&rsquo;ll save you a seat.</p>
        )}
      </div>
    </form>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="font-semibold">{label}</span>
      {hint && <span className="block text-sm text-grey">{hint}</span>}
      <span className="mt-1.5 block">{children}</span>
    </label>
  );
}
