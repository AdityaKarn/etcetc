"use client";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="gutter py-20">
      <h1 className="display text-[clamp(4rem,13vw,11rem)]">The film snapped.</h1>
      <p className="mt-6 max-w-[44ch] text-xl">Something broke on our side. If you were paying, your booking is safe with us, so check your email before you try again.</p>
      <button className="btn mt-8" onClick={reset}>Load the page again</button>
    </main>
  );
}
