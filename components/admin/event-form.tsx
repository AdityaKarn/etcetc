import { ActionForm, Submit } from "@/components/admin/forms";
import { saveEvent } from "@/lib/admin/event-actions";
import type { AdminEvent } from "@/lib/admin/queries";

/** What a date-and-time box needs: Bengaluru wall-clock time. */
const local = (iso: string | null | undefined) => (iso ? new Date(new Date(iso).getTime() + 5.5 * 36e5).toISOString().slice(0, 16) : "");

function F({ label, hint, wide, children }: { label: string; hint?: string; wide?: boolean; children: React.ReactNode }) {
  return <label className={`block ${wide ? "sm:col-span-2" : ""}`}><span className="font-semibold">{label}</span>{hint && <span className="block text-sm leading-snug text-grey">{hint}</span>}<span className="mt-1 block">{children}</span></label>;
}
const group = "grid gap-4 border-t border-line pt-5 sm:grid-cols-2";

export function EventForm({ event: e, defaults = {} }: { event?: AdminEvent; defaults?: Partial<AdminEvent> }) {
  const v = { ...defaults, ...e } as Partial<AdminEvent>;
  return (
    <ActionForm action={saveEvent.bind(null, e?.id ?? null)} className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <F label="Film title" wide><input className="field" name="film_title" required defaultValue={v.film_title ?? ""} /></F>
        <F label="Director"><input className="field" name="film_director" defaultValue={v.film_director ?? ""} /></F>
        <F label="Release year"><input className="field" name="film_year" inputMode="numeric" pattern="\d{4}" defaultValue={v.film_year ?? ""} /></F>
        <F label="Screening number"><input className="field" name="screening_number" type="number" min={1} required defaultValue={v.screening_number} /></F>
        <F label="Theme or edition" hint="Optional."><input className="field" name="edition" defaultValue={v.edition ?? ""} /></F>
        <F label="In a sentence" hint="Shown under the title, and in link previews." wide><input className="field" name="summary" maxLength={300} defaultValue={v.summary ?? ""} /></F>
        <F label="About the evening" hint="Leave a blank line between paragraphs. *Stars* make italics, **double stars** make bold, and [words](https://…) make a link." wide><textarea className="field" name="description" rows={8} defaultValue={v.description ?? ""} /></F>
      </div>
      <div className={group}>
        <F label="Date"><input className="field" name="event_date" type="date" required defaultValue={v.event_date} /></F>
        <F label="Starts at"><input className="field" name="start_time" type="time" required defaultValue={v.start_time?.slice(0, 5) ?? "19:00"} /></F>
        <F label="Venue name"><input className="field" name="venue_name" defaultValue={v.venue_name ?? ""} /></F>
        <F label="Who can see the venue">
          <select className="field" name="venue_visibility" defaultValue={v.venue_visibility ?? "after_booking"}>
            <option value="after_booking">Only people who&rsquo;ve booked</option><option value="public">Everyone</option><option value="admin_only">Only you</option>
          </select></F>
        <F label="Full address" wide><input className="field" name="venue_address" defaultValue={v.venue_address ?? ""} /></F>
        <F label="Neighbourhood" hint="Shown to everyone unless only you can see the venue." wide><input className="field" name="venue_area" defaultValue={v.venue_area ?? ""} /></F>
      </div>
      <div className={group}>
        <F label="Price per seat, in rupees"><input className="field" name="ticket_price" type="number" min={1} step="0.01" required defaultValue={v.ticket_price ? v.ticket_price / 100 : ""} /></F>
        <F label="Total seats"><input className="field" name="capacity" type="number" min={1} required defaultValue={v.capacity} /></F>
        <F label="Most seats in one booking"><input className="field" name="max_seats_per_booking" type="number" min={1} max={50} required defaultValue={v.max_seats_per_booking ?? 4} /></F>
        <span className="hidden sm:block" />
        <F label="Booking opens" hint="Optional. Leave empty to open as soon as you say so."><input className="field" name="booking_opens_at" type="datetime-local" defaultValue={local(v.booking_opens_at)} /></F>
        <F label="Booking closes" hint="Optional. Otherwise it closes when the film starts."><input className="field" name="booking_closes_at" type="datetime-local" defaultValue={local(v.booking_closes_at)} /></F>
      </div>
      <div className={group}>
        <F label="Background colour" hint="Fills the band behind the poster."><input className="field !p-1" name="background_color" type="color" defaultValue={v.background_color ?? "#1b1a18"} /></F>
        <F label="Accent colour" hint="Buttons and small details. While this is the next screening, it colours the whole site."><input className="field !p-1" name="accent_color" type="color" defaultValue={v.accent_color ?? "#2f45d8"} /></F>
        <F label="Web address" hint="Optional. We'll use screening-006 if you leave it empty." wide><input className="field" name="slug" defaultValue={v.slug ?? ""} /></F>
      </div>
      <Submit>{e ? "Save changes" : "Save as a draft"}</Submit>
    </ActionForm>
  );
}
