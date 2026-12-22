import { EventForm } from "@/components/admin/event-form";
import { PageHead, Panel } from "@/components/admin/ui";
import { listEvents } from "@/lib/admin/queries";
import { requireAdmin } from "@/lib/auth";

export const metadata = { title: "New screening" };
export default async function NewEvent() {
  await requireAdmin();
  const last = (await listEvents())[0];
  return (
    <>
      <PageHead title="New screening" />
      <Panel note="Nobody sees this until you publish it. You add the poster on the next page.">
        <EventForm defaults={{
          screening_number: (last?.screening_number ?? 0) + 1,
          // Venue and numbers tend to stay the same, so start from last time.
          ...(last && { venue_name: last.venue_name, venue_address: last.venue_address, venue_area: last.venue_area, venue_visibility: last.venue_visibility, ticket_price: last.ticket_price, capacity: last.capacity, max_seats_per_booking: last.max_seats_per_booking, start_time: last.start_time }),
        }} />
      </Panel>
    </>
  );
}
