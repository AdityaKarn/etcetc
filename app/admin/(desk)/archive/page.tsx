import Link from "next/link";
import { PageHead } from "@/components/admin/ui";
import { listArchives } from "@/lib/admin/queries";
import { requireStaff } from "@/lib/auth";
import { plainDate, screeningNo } from "@/lib/format";

export const metadata = { title: "Archive" };
export default async function Archives() {
  await requireStaff();
  const all = await listArchives();
  return (
    <>
      <PageHead title="Archive" />
      <p className="-mt-3 mb-6 max-w-[65ch] text-grey">When you mark a screening as completed, its entry appears here with the poster and details already in place.</p>
      <ul className="divide-y divide-line border border-line bg-white">
        {all.map((a) => (
          <li key={a.id}><Link href={`/admin/archive/${a.id}`} className="flex flex-wrap items-center justify-between gap-3 p-4 hover:bg-paper/50">
            <span><strong>{screeningNo(a.event.screening_number)} {a.title}</strong><span className="block text-grey">{plainDate(a.screening_date)}</span></span>
            <span className={`px-2 py-0.5 text-sm font-semibold ${a.published ? "bg-[#d9ecdd] text-[#17492a]" : "bg-[#f8ebc4] text-[#574300]"}`}>{a.published ? "Published" : "Draft"}</span></Link></li>
        ))}
        {all.length === 0 && <li className="p-6">Nothing to archive yet.</li>}
      </ul>
    </>
  );
}
