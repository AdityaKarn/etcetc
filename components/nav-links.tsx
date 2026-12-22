"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const links = [["/", "Home"], ["/events", "Events"], ["/archive", "Archive"], ["/about", "About"]] as const;

export function NavLinks() {
  const path = usePathname();
  return (
    <ul className="flex gap-x-5 sm:gap-x-7">
      {links.map(([href, label]) => {
        const here = href === "/" ? path === "/" : path.startsWith(href);
        return (
          <li key={href}>
            <Link href={href} aria-current={here ? "page" : undefined}
              className={`inline-flex min-h-11 items-center font-semibold underline-offset-[0.35em] decoration-[3px] hover:underline ${here ? "underline" : ""}`}>
              {label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
