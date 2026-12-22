"use client";
import Image from "next/image";
import { useEffect, useState, useTransition } from "react";
import { Notice } from "@/components/admin/forms";
import { Uploader } from "@/components/admin/uploader";
import type { FormState } from "@/lib/admin/util";
import { videoEmbed } from "@/lib/blocks";
import { mediaUrl } from "@/lib/media-url";
import type { Block, BlockContent, BlockLayout, BlockType, Media, MediaType } from "@/lib/types";

type Item = Block & { key: string };
const names: Record<BlockType, string> = {
  text: "Text", image: "One picture", gallery: "Gallery", poster: "Poster", image_text: "Picture and text", quote: "Quote", menu: "Menu", video: "Video", divider: "Divider or note",
};
const start: Partial<Record<BlockType, BlockContent>> = { gallery: { mediaIds: [], layout: { size: "full" } }, menu: { heading: "What we ate", items: [{ name: "", note: "" }], layout: { size: "small", tilt: "left", paper: "receipt" } }, image_text: { layout: { size: "wide" } } };
let n = 0;
const key = () => `b${n++}`;

export function BlockEditor({ initial, media: first, eventId, uploadType, save }: {
  initial: Block[]; media: Media[]; eventId: string; uploadType: MediaType; save: (b: Block[]) => Promise<FormState>;
}) {
  const [items, setItems] = useState<Item[]>(() => initial.map((b, i) => ({ ...b, key: `i${i}` })));
  const [media, setMedia] = useState(first);
  const [open, setOpen] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [state, setState] = useState<FormState>(null);
  const [pending, begin] = useTransition();
  const [drag, setDrag] = useState<string | null>(null);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    addEventListener("beforeunload", warn);
    return () => removeEventListener("beforeunload", warn);
  }, [dirty]);

  const change = (next: Item[]) => { setItems(next); setDirty(true); setState(null); };
  const patch = (k: string, c: Partial<BlockContent>) => change(items.map((b) => (b.key === k ? { ...b, content: { ...b.content, ...c } } : b)));
  const move = (from: number, to: number) => {
    if (to < 0 || to >= items.length || from === to) return;
    const next = [...items]; next.splice(to, 0, ...next.splice(from, 1)); change(next);
  };
  const add = (type: BlockType) => { const k = key(); change([...items, { key: k, type, content: { layout: { size: "half" }, ...start[type] } }]); setOpen(k); };
  const submit = () => begin(async () => {
    const r = await save(items.map(({ type, content }) => ({ type, content })));
    setState(r); if (r?.ok) setDirty(false);
  });

  return (
    <div>
      <ol className="space-y-2">
        {items.map((b, i) => (
          <li key={b.key} onDragOver={(e) => { if (drag) e.preventDefault(); }}
            onDrop={() => { if (drag) move(items.findIndex((x) => x.key === drag), i); setDrag(null); }}
            className={`border bg-white ${drag === b.key ? "border-dashed border-ink opacity-50" : "border-line"}`}>
            <div className="flex items-center gap-1 pr-1">
              <span draggable onDragStart={() => setDrag(b.key)} onDragEnd={() => setDrag(null)} title="Drag to reorder" aria-hidden className="hidden cursor-grab px-3 py-3 text-grey sm:block">⠿</span>
              <button type="button" aria-expanded={open === b.key} onClick={() => setOpen(open === b.key ? null : b.key)} className="flex min-h-12 min-w-0 flex-1 items-center gap-3 px-3 text-left sm:px-0">
                <strong className="shrink-0">{names[b.type]}</strong><span className="truncate text-grey">{summary(b, media)}</span>
              </button>
              <button type="button" aria-label={`Move ${names[b.type]} up`} disabled={i === 0} onClick={() => move(i, i - 1)} className="size-11 disabled:text-line">↑</button>
              <button type="button" aria-label={`Move ${names[b.type]} down`} disabled={i === items.length - 1} onClick={() => move(i, i + 1)} className="size-11 disabled:text-line">↓</button>
              <button type="button" onClick={() => change(items.filter((x) => x.key !== b.key))} className="min-h-11 px-3 text-[#a02219] hover:underline">Remove</button>
            </div>
            {open === b.key && <div className="space-y-4 border-t border-line p-4"><Fields b={b} media={media} patch={(c) => patch(b.key, c)} /><Layout b={b} patch={(c) => patch(b.key, c)} /></div>}
          </li>
        ))}
        {items.length === 0 && <li className="border border-dashed border-line p-5 text-grey">Nothing here yet. Add your first piece below.</li>}
      </ol>
      <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Add a block">
        {(Object.keys(names) as BlockType[]).map((t) => <button key={t} type="button" onClick={() => add(t)} className="min-h-11 border border-line bg-white px-3 font-semibold hover:border-ink">+ {names[t]}</button>)}
      </div>
      <div className="mt-6 border-t border-line pt-5">
        <Uploader eventId={eventId} type={uploadType} label="Upload pictures to use here" onDone={(m) => setMedia((x) => [...x, ...m])} />
      </div>
      <div className="sticky bottom-0 -mx-5 mt-6 flex flex-wrap items-center gap-4 border-t border-line bg-white px-5 py-3 sm:-mx-6 sm:px-6">
        <button type="button" className="btn" onClick={submit} disabled={pending || !dirty}>{pending ? "Saving…" : "Save the layout"}</button>
        {dirty && !pending && <span className="text-grey">You have unsaved changes.</span>}
        <Notice state={state} />
      </div>
    </div>
  );
}

function summary(b: Block, media: Media[]) {
  const c = b.content;
  if (b.type === "gallery") return `${c.mediaIds?.length ?? 0} pictures`;
  if (b.type === "menu") return c.items?.map((x) => x.name).filter(Boolean).join(", ") || "Empty";
  const m = media.find((x) => x.id === c.mediaId);
  return c.heading || c.quote || c.caption || c.body || m?.caption || m?.alt_text || c.url || "";
}

const T = ({ label, hint, value, onChange, rows, max = 400 }: { label: string; hint?: string; value?: string; onChange: (v: string) => void; rows?: number; max?: number }) => (
  <label className="block"><span className="font-semibold">{label}</span>{hint && <span className="block text-sm text-grey">{hint}</span>}
    {rows ? <textarea className="field mt-1" rows={rows} maxLength={max} value={value ?? ""} onChange={(e) => onChange(e.target.value)} />
      : <input className="field mt-1" maxLength={max} value={value ?? ""} onChange={(e) => onChange(e.target.value)} />}</label>
);

function Fields({ b, media, patch }: { b: Item; media: Media[]; patch: (c: Partial<BlockContent>) => void }) {
  const c = b.content;
  const heading = <T label="Heading (optional)" value={c.heading} max={200} onChange={(heading) => patch({ heading })} />;
  const body = <T label="Text" hint="Blank line for a new paragraph. *Italic*, **bold**, [link](https://…)" rows={6} max={8000} value={c.body} onChange={(body) => patch({ body })} />;
  const one = <Picker media={media} chosen={c.mediaId ? [c.mediaId] : []} onPick={(id) => patch({ mediaId: id === c.mediaId ? undefined : id })} />;
  switch (b.type) {
    case "text": return <>{heading}{body}<label className="flex min-h-11 items-center gap-3"><input type="checkbox" className="size-5" checked={!!c.collapsed} onChange={(e) => patch({ collapsed: e.target.checked })} />Fold it away behind its heading, so people can open it</label></>;
    case "image": return <>{one}<T label="Caption (optional)" hint="Leave empty to use the picture's own caption." value={c.caption} onChange={(caption) => patch({ caption })} /></>;
    case "gallery": return <>{heading}<Picker media={media} chosen={c.mediaIds ?? []} onPick={(id) => { const l = c.mediaIds ?? []; patch({ mediaIds: l.includes(id) ? l.filter((x) => x !== id) : [...l, id] }); }} ordered /></>;
    case "image_text": return <>{one}{heading}{body}<label className="block"><span className="font-semibold">Picture goes on the</span><select className="field mt-1" value={c.side ?? "left"} onChange={(e) => patch({ side: e.target.value as "left" })}><option value="left">left</option><option value="right">right</option></select></label></>;
    case "quote": return <><T label="Quote" rows={3} max={1000} value={c.quote} onChange={(quote) => patch({ quote })} /><T label="Who said it (optional)" max={200} value={c.attribution} onChange={(attribution) => patch({ attribution })} /></>;
    case "video": return <><T label="YouTube or Vimeo link" value={c.url} max={500} onChange={(url) => patch({ url })} />{c.url && !videoEmbed(c.url) && <p className="text-[#a02219]">That doesn&rsquo;t look like a YouTube or Vimeo video link.</p>}<T label="Caption (optional)" value={c.caption} onChange={(caption) => patch({ caption })} /></>;
    case "divider": return <><T label="Note in the middle (optional)" value={c.caption} onChange={(caption) => patch({ caption })} /><p className="font-semibold">Or a small picture, such as a ticket stub</p>{one}</>;
    case "poster": return <p className="text-grey">Shows this screening&rsquo;s poster, whole. Without this block, the poster sits at the top of the page.</p>;
    case "menu": {
      const items = c.items ?? [];
      const set = (i: number, v: Partial<{ name: string; note: string }>) => patch({ items: items.map((x, j) => (j === i ? { ...x, ...v } : x)) });
      return (
        <>{heading}
          <ul className="space-y-2">{items.map((x, i) => (
            <li key={i} className="flex flex-wrap gap-2 sm:flex-nowrap">
              <input aria-label={`Dish ${i + 1}`} placeholder="Dish or drink" className="field sm:w-2/5" maxLength={120} value={x.name} onChange={(e) => set(i, { name: e.target.value })} />
              <input aria-label={`About dish ${i + 1}`} placeholder="What was in it" className="field flex-1" maxLength={400} value={x.note ?? ""} onChange={(e) => set(i, { note: e.target.value })} />
              <button type="button" aria-label={`Remove dish ${i + 1}`} onClick={() => patch({ items: items.filter((_, j) => j !== i) })} className="size-12 text-xl text-[#a02219]">&times;</button>
            </li>))}</ul>
          <button type="button" className="link min-h-11 font-semibold" onClick={() => patch({ items: [...items, { name: "", note: "" }] })}>Add another</button>
          <T label="Note at the bottom (optional)" rows={2} value={c.body} onChange={(body) => patch({ body })} /></>
      );
    }
  }
}

function Picker({ media, chosen, onPick, ordered }: { media: Media[]; chosen: string[]; onPick: (id: string) => void; ordered?: boolean }) {
  const usable = media.filter((m) => m.storage_path && m.media_type !== "poster");
  if (!usable.length) return <p className="border border-dashed border-line p-4 text-grey">No pictures for this screening yet. Upload some below.</p>;
  return (
    <div>
      {ordered && <p className="mb-2 text-sm text-grey">They appear in the order you tap them.</p>}
      <ul className="flex max-h-80 flex-wrap gap-2 overflow-y-auto">
        {usable.map((m) => {
          const at = chosen.indexOf(m.id);
          return (
            <li key={m.id}><button type="button" aria-pressed={at >= 0} aria-label={m.alt_text || m.caption || "Picture"} onClick={() => onPick(m.id)} className={`relative block p-1 ${at >= 0 ? "bg-ink" : "bg-paper"}`}>
              <Image src={mediaUrl(m.storage_path!)} width={m.width} height={m.height} alt="" sizes="160px" className="h-24 w-auto" />
              {at >= 0 && <span className="absolute left-0 top-0 bg-ink px-2 font-bold text-white">{ordered ? at + 1 : "✓"}</span>}
              {(m.consent === "pending") && <span className="absolute inset-x-1 bottom-1 bg-[#f8ebc4] text-xs text-[#574300]">Not cleared</span>}
            </button></li>
          );
        })}
      </ul>
    </div>
  );
}

function Layout({ b, patch }: { b: Item; patch: (c: Partial<BlockContent>) => void }) {
  const l = b.content.layout ?? {};
  const set = (v: BlockLayout) => patch({ layout: { ...l, ...v } });
  const S = ({ label, value, options, on }: { label: string; value: string; options: [string, string][]; on: (v: string) => void }) => (
    <label className="block"><span className="text-sm font-semibold">{label}</span><select className="field mt-1" value={value} onChange={(e) => on(e.target.value)}>{options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>
  );
  return (
    <div className="grid grid-cols-2 gap-3 bg-[#f7f6f3] p-3 sm:grid-cols-4">
      {S({ label: "Width", value: l.size ?? "half", on: (v) => set({ size: v as BlockLayout["size"] }), options: [["small", "A third"], ["half", "Half"], ["wide", "Two thirds"], ["full", b.type === "image" ? "Edge to edge" : "Full width"]] })}
      {S({ label: "Position", value: l.align ?? "start", on: (v) => set({ align: v as BlockLayout["align"] }), options: [["start", "Left"], ["center", "Middle"], ["end", "Right"]] })}
      {S({ label: "Tilt", value: l.tilt ?? "none", on: (v) => set({ tilt: v as BlockLayout["tilt"] }), options: [["none", "Straight"], ["left", "To the left"], ["right", "To the right"]] })}
      {["text", "quote", "menu"].includes(b.type) && S({ label: "Paper", value: l.paper ?? "none", on: (v) => set({ paper: v as BlockLayout["paper"] }), options: [["none", "None"], ["card", "Taped card"], ["clipping", "Newspaper clipping"], ["receipt", "Receipt"], ["accent", "Accent colour"]] })}
      <p className="col-span-full text-sm text-grey">A piece on the left and the next one on the right share a row if both fit. On phones everything stacks.</p>
    </div>
  );
}
