"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

export function AdminNav({ links }: { links: [string, string][] }) {
  const path = usePathname();
  return (
    <ul className="flex flex-wrap gap-x-1">
      {links.map(([href, label]) => {
        const here = href === "/admin" ? path === href : path.startsWith(href);
        return <li key={href}><Link href={href} aria-current={here ? "page" : undefined} className={`inline-flex min-h-11 items-center px-3 font-semibold ${here ? "bg-ink text-white" : "hover:bg-paper"}`}>{label}</Link></li>;
      })}
    </ul>
  );
}
