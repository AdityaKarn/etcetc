import Link from "next/link";
import { AdminNav } from "@/components/admin/nav";
import { Wordmark } from "@/components/wordmark";
import { signOut } from "@/lib/admin/auth-actions";
import { requireStaff } from "@/lib/auth";

export default async function Desk({ children }: { children: React.ReactNode }) {
  const staff = await requireStaff();
  const admin: [string, string][] = [["/admin", "Overview"], ["/admin/events", "Screenings"], ["/admin/bookings", "Bookings"]];
  const both: [string, string][] = [["/admin/archive", "Archive"], ["/admin/media", "Media"], ["/admin/account", "Account"]];
  return (
    <div className="min-h-dvh bg-[#f7f6f3] text-base">
      <header className="flex flex-wrap items-center gap-x-6 gap-y-1 border-b border-line bg-white px-4 py-2 sm:px-6">
        <Link href="/admin" className="text-2xl"><Wordmark /></Link>
        <nav aria-label="Admin" className="order-3 w-full lg:order-none lg:w-auto"><AdminNav links={staff.role === "admin" ? [...admin, ...both] : both} /></nav>
        <div className="ml-auto flex items-center gap-5">
          <Link href="/" className="link">See the site</Link>
          <form action={signOut}><button className="link min-h-11">Sign out</button></form>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">{children}</main>
    </div>
  );
}
