"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Asks the server again for a couple of minutes, in case the payment is confirmed late. */
export function KeepChecking() {
  const router = useRouter();
  useEffect(() => {
    let tries = 0;
    const t = setInterval(() => { if (++tries > 40) clearInterval(t); else router.refresh(); }, 3000);
    return () => clearInterval(t);
  }, [router]);
  return null;
}
