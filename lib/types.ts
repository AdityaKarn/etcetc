export type BookingState =
  | "open" | "opens_soon" | "announced" | "all_held" | "sold_out" | "closed" | "cancelled" | "past";

export type EventStatus =
  | "draft" | "published" | "booking_open" | "sold_out" | "booking_closed" | "completed" | "cancelled";

export type PublicEvent = {
  id: string;
  screening_number: number;
  slug: string;
  edition: string | null;
  film_title: string;
  film_director: string | null;
  film_year: number | null;
  summary: string | null;
  description: string | null;
  blocks: Block[];
  accent_color: string;
  background_color: string | null;
  event_date: string;
  start_time: string;
  starts_at: string;
  ticket_price: number;
  max_seats_per_booking: number;
  booking_opens_at: string | null;
  booking_closes_at: string | null;
  updated_at: string;
  venue_visibility: "public" | "after_booking" | "admin_only";
  venue_name: string | null;
  venue_address: string | null;
  venue_area: string | null;
  poster_path: string | null;
  poster_width: number | null;
  poster_height: number | null;
  poster_alt: string | null;
  archive_slug: string | null;
  seats_left: number;
  booking_state: BookingState;
};

export type MediaType = "poster" | "event_image" | "photo" | "ephemera";
export type Consent = "not_needed" | "given" | "pending" | "withdrawn";

export type Media = {
  id: string;
  event_id: string | null;
  storage_path: string | null;
  media_type: MediaType;
  caption: string | null;
  alt_text: string;
  credit: string | null;
  width: number;
  height: number;
  featured: boolean;
  sort_order: number;
  consent: Consent;
};

export type Archive = {
  id: string;
  event_id: string;
  slug: string;
  title: string;
  introduction: string | null;
  closing_note: string | null;
  screening_date: string;
  published: boolean;
  published_at: string | null;
  updated_at: string;
};

export type BlockType = "text" | "image" | "gallery" | "poster" | "image_text" | "quote" | "menu" | "video" | "divider";

export type BlockLayout = {
  size?: "small" | "half" | "wide" | "full";
  align?: "start" | "center" | "end";
  tilt?: "none" | "left" | "right";
  paper?: "none" | "card" | "receipt" | "clipping" | "accent";
};

export type MenuItem = { name: string; note?: string };

/** One loose shape for every block; each type reads the fields it needs. */
export type BlockContent = {
  layout?: BlockLayout;
  heading?: string;
  body?: string;
  mediaId?: string;
  mediaIds?: string[];
  caption?: string;
  side?: "left" | "right";
  quote?: string;
  attribution?: string;
  items?: MenuItem[];
  url?: string;
  collapsed?: boolean;
};

export type Block = { id?: string; type: BlockType; content: BlockContent };
