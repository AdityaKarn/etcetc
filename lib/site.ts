// The handful of facts about the club that aren't in the database.
export const site = {
  name: "etc. etc.",
  tagline: "A little film club for everything that happens around the film.",
  city: "Bengaluru, India",
  url: (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, ""),
  instagram: process.env.NEXT_PUBLIC_INSTAGRAM_URL ?? "https://www.instagram.com/",
  email: process.env.NEXT_PUBLIC_CONTACT_EMAIL ?? "hello@example.com",
  /** Shown as a strip across the top while the site holds sample content. */
  previewNotice: process.env.NEXT_PUBLIC_PREVIEW_NOTICE ?? "",
};
