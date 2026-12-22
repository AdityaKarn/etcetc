import type { Metadata } from "next";
import { site } from "@/lib/site";

export const metadata: Metadata = { title: "The fine print", description: "Bookings, refunds, privacy and photographs at etc. etc.", alternates: { canonical: "/fine-print" } };

// Draft wording. The club should read and agree to every line before taking payments.
const sections: [string, string[]][] = [
  ["Bookings", [
    "Your seats are booked once your payment is confirmed and you have a reference that starts with ETC. Filling in the form holds them for a few minutes, nothing more.",
    "Payments are handled by Razorpay. We never see or store your card or bank details.",
  ]],
  ["Cancellations and refunds", [
    "If we cancel a screening, you get all your money back, to the account you paid from. Refunds usually take a few working days to show up.",
    "If you can't make it, write to us as early as you can and we'll do our best to help.",
    "If a payment goes through but the seats have already gone, we refund it in full.",
  ]],
  ["What we keep", [
    "When you book we keep your name, email, phone number, seats, and any note you leave about access or food. We use them to run the evening and to reach you about it. We don't sell them or pass them around.",
    "The services that help us run the site (payments, email and hosting) handle what they need to do their part.",
    "Write to us if you'd like to see or delete what we hold about you.",
  ]],
  ["Photographs", [
    "We take photos at screenings and put some of them in the archive. We ask before we publish a photo you can be recognised in.",
    "Changed your mind? Write to us and we'll take it down.",
  ]],
];

export default function FinePrint() {
  return (
    <div className="gutter pt-10">
      <h1 className="display text-[clamp(4rem,14vw,12rem)]">The fine print</h1>
      <div className="mt-10 border-t-2 border-ink">
        {sections.map(([title, lines]) => (
          <section key={title} className="grid gap-x-10 gap-y-3 border-b border-line py-8 md:grid-cols-[18rem_1fr]">
            <h2 className="text-2xl font-bold leading-tight">{title}</h2>
            <div className="max-w-[62ch] space-y-3">{lines.map((l) => <p key={l}>{l}</p>)}</div>
          </section>
        ))}
      </div>
      <p className="py-8 text-lg">Questions? <a className="link" href={`mailto:${site.email}`}>{site.email}</a>. We&rsquo;re in {site.city}.</p>
    </div>
  );
}
