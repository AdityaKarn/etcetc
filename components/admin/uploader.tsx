"use client";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { finishUpload, startUpload } from "@/lib/admin/media-actions";
import type { Media, MediaType } from "@/lib/types";

const ACCEPT = "image/jpeg,image/png,image/webp,image/avif,image/tiff";

export function Uploader({ eventId, type, label, multiple = true, onDone }: {
  eventId: string; type: MediaType; label: string; multiple?: boolean; onDone?: (m: Media[]) => void;
}) {
  const router = useRouter();
  const id = useId();
  const [consent, setConsent] = useState<"pending" | "given" | "not_needed">("pending");
  const [progress, setProgress] = useState("");
  const [errors, setErrors] = useState<string[]>([]);
  const people = type === "photo" || type === "event_image";

  async function upload(files: File[]) {
    const done: Media[] = [], bad: string[] = [];
    for (const [i, file] of files.entries()) {
      setProgress(`Uploading ${i + 1} of ${files.length}…`);
      try {
        if (file.size > 40 * 1024 * 1024) throw new Error("It's over 40 MB.");
        const start = await startUpload(eventId, file.type);
        if ("error" in start) throw new Error(start.error);
        const put = await fetch(start.url, { method: "PUT", headers: { "Content-Type": file.type }, body: file });
        if (!put.ok) throw new Error("The upload was interrupted.");
        const end = await finishUpload({ eventId, path: start.path, type, consent: people ? consent : "not_needed" });
        if ("error" in end) throw new Error(end.error);
        done.push(end.media);
      } catch (e) {
        bad.push(`${file.name}: ${e instanceof Error ? e.message : "didn't upload."}`);
      }
    }
    setProgress("");
    setErrors(bad);
    if (done.length) { onDone?.(done); router.refresh(); }
  }

  return (
    <div className="space-y-3">
      {people && (
        <label className="block max-w-md"><span className="font-semibold">Can people be recognised in these?</span>
          <select className="field mt-1" value={consent} onChange={(e) => setConsent(e.target.value as typeof consent)}>
            <option value="pending">Yes, and I still need to ask them</option>
            <option value="given">Yes, and they&rsquo;ve all said it&rsquo;s fine</option>
            <option value="not_needed">No, nobody can be recognised</option>
          </select>
          {consent === "pending" && <span className="mt-1 block text-sm text-grey">They&rsquo;ll stay off the public site until you change this.</span>}
        </label>
      )}
      <label htmlFor={id} className={`btn btn-quiet cursor-pointer focus-within:outline-3 ${progress ? "pointer-events-none opacity-60" : ""}`}>
        {progress || label}
        <input id={id} type="file" accept={ACCEPT} multiple={multiple} disabled={!!progress} className="sr-only"
          onChange={(e) => { const f = [...(e.target.files ?? [])]; e.target.value = ""; if (f.length) void upload(f); }} />
      </label>
      <div aria-live="polite">{errors.map((e) => <p key={e} className="text-[#a02219]">{e}</p>)}</div>
    </div>
  );
}
