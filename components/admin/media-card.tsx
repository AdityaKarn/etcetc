"use client";
import Image from "next/image";
import { useState, useTransition } from "react";
import { ActionButton, Notice } from "@/components/admin/forms";
import { choosePoster, deleteMedia, saveMedia } from "@/lib/admin/media-actions";
import type { FormState } from "@/lib/admin/util";
import { mediaUrl } from "@/lib/media-url";
import type { Consent, Media, MediaType } from "@/lib/types";

export function MediaCard({ media: m, screening, canPickPoster }: { media: Media; screening: string; canPickPoster: boolean }) {
  const [v, setV] = useState({ caption: m.caption ?? "", alt_text: m.alt_text, credit: m.credit ?? "", media_type: m.media_type, consent: m.consent, featured: m.featured });
  const [state, setState] = useState<FormState>(null);
  const [pending, start] = useTransition();
  const [gone, setGone] = useState(false);
  if (gone) return null;
  const set = (x: Partial<typeof v>) => { setV({ ...v, ...x }); setState(null); };
  return (
    <li className="flex flex-col border border-line bg-white">
      <div className="grid h-56 place-items-center bg-paper p-2">
        {m.storage_path ? <Image src={mediaUrl(m.storage_path)} width={m.width} height={m.height} alt={m.alt_text} sizes="360px" className="max-h-52 w-auto" /> : <p className="p-4 text-center text-grey">Taken down. The original is still in private storage.</p>}
      </div>
      <form className="flex flex-1 flex-col gap-3 p-4" onSubmit={(e) => { e.preventDefault(); start(async () => setState(await saveMedia(m.id, v))); }}>
        <p className="text-sm text-grey">{screening}</p>
        <label className="block text-sm font-semibold">What&rsquo;s in the picture<span className="block font-normal text-grey">For people who can&rsquo;t see it.</span><input className="field mt-1 font-normal" value={v.alt_text} maxLength={300} onChange={(e) => set({ alt_text: e.target.value })} /></label>
        <label className="block text-sm font-semibold">Caption<input className="field mt-1 font-normal" value={v.caption} maxLength={300} onChange={(e) => set({ caption: e.target.value })} /></label>
        <label className="block text-sm font-semibold">Photo by<input className="field mt-1 font-normal" value={v.credit} maxLength={120} onChange={(e) => set({ credit: e.target.value })} /></label>
        <label className="block text-sm font-semibold">Kind<select className="field mt-1 font-normal" value={v.media_type} onChange={(e) => set({ media_type: e.target.value as MediaType })}><option value="photo">Photo from the night</option><option value="ephemera">Printed thing</option><option value="event_image">Picture for the event page</option><option value="poster">Poster</option></select></label>
        <label className="block text-sm font-semibold">Permission<select className="field mt-1 font-normal" value={v.consent} onChange={(e) => set({ consent: e.target.value as Consent })}><option value="not_needed">Nobody can be recognised</option><option value="given">Everyone&rsquo;s said yes</option><option value="pending">Still asking (hidden)</option><option value="withdrawn">Someone said no (take it down)</option></select></label>
        <label className="flex min-h-11 items-center gap-3"><input type="checkbox" className="size-5" checked={v.featured} onChange={(e) => set({ featured: e.target.checked })} />Show it on the homepage first</label>
        <div className="mt-auto flex flex-wrap gap-2">
          <button className="btn min-h-11" disabled={pending}>{pending ? "Saving…" : "Save"}</button>
          {canPickPoster && v.media_type === "poster" && m.event_id && <ActionButton action={() => choosePoster(m.event_id!, m.id)}>Use as poster</ActionButton>}
          <ActionButton danger confirm="Delete this picture and its original file? This can't be undone. If someone asked for it to come down, set Permission to “Someone said no” instead and the original is kept privately." action={async () => { const r = await deleteMedia(m.id); if (r?.ok) setGone(true); return r; }}>Delete</ActionButton>
        </div>
        <Notice state={state} />
      </form>
    </li>
  );
}
