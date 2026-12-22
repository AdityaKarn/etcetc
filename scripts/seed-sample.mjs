// Fills an EMPTY database with sample screenings so the design has something to show.
// The films are real and old; the screenings, menus, scores and photographs are made up.
//   npm run seed:sample
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { processImage } from "../lib/process-image.ts";

const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
const must = ({ data, error }) => { if (error) throw new Error(error.message); return data; };
if (must(await db.from("events").select("id").limit(1)).length) {
  console.error("This database already has screenings in it. Sample content is only for an empty one.");
  process.exit(1);
}

const day = (offset) => new Date(Date.now() + offset * 864e5 + 5.5 * 36e5).toISOString().slice(0, 10);
// The next Saturday at least `offset` days away.
const saturday = (offset) => { let d = offset; while (new Date(day(d) + "T00:00:00Z").getUTCDay() !== 6) d++; return day(d); };

async function media(event, file, type, alt, caption = null, extra = {}) {
  const raw = await readFile(new URL(`../supabase/sample/${file}.jpg`, import.meta.url));
  const web = await processImage(raw);
  const id = randomUUID(), folder = event.slug;
  const original = `${folder}/${id}.jpg`, path = `${folder}/${id}.${web.ext}`;
  must(await db.storage.from("originals").upload(original, raw, { contentType: "image/jpeg" }));
  must(await db.storage.from("media").upload(path, web.data, { contentType: web.type, cacheControl: "31536000" }));
  return must(await db.from("media").insert({
    id, event_id: event.id, original_path: original, storage_path: path, media_type: type, alt_text: alt, caption,
    width: web.width, height: web.height, consent: "not_needed", ...extra,
  }).select().single());
}

async function screening(e, posterAlt) {
  const n = String(e.screening_number).padStart(3, "0");
  const event = must(await db.from("events").insert({
    slug: `screening-${n}`, start_time: "19:00", ticket_price: 45000, capacity: 18, max_seats_per_booking: 4,
    venue_name: "Sample venue", venue_address: "12 Example Street, Indiranagar, Bengaluru 560038", venue_area: "Indiranagar", ...e,
    // Finished screenings are completed below, the way the admin would do it.
    status: e.status === "completed" ? "booking_closed" : e.status,
  }).select().single());
  const poster = await media(event, `poster-${n}`, "poster", posterAlt);
  must(await db.from("events").update({ poster_media_id: poster.id }).eq("id", event.id));
  if (e.status === "completed") must(await db.from("events").update({ status: "completed" }).eq("id", event.id));
  return event;
}

async function archive(event, { closing, blocks }) {
  const a = must(await db.from("archives").select("id").eq("event_id", event.id).single());
  must(await db.rpc("save_archive_blocks", { p_archive: a.id, p_blocks: blocks }));
  must(await db.from("archives").update({ closing_note: closing, published: true, published_at: new Date().toISOString() }).eq("id", a.id));
}
const L = (size, align = "start", tilt = "none", paper) => ({ size, align, tilt, ...(paper && { paper }) });

const jobs = [
  async () => {
    const e = await screening({
      screening_number: 1, film_title: "Nosferatu", film_director: "F. W. Murnau", film_year: 1922, edition: "After dark",
      summary: "Our first one. A silent vampire, a borrowed projector and far too much garlic bread.",
      event_date: saturday(-300), accent_color: "#7d7612", background_color: "#d9d23a", status: "completed",
    }, "A long-fingered shadow reaching over a staircase, on acid yellow");
    const beam = await media(e, "photo-beam", "photo", "A projector beam full of dust crossing a dark room", "The projector, on loan and on its best behaviour.", { featured: true, sort_order: 1 });
    const lights = await media(e, "photo-lights", "photo", "Two people under strings of lights, looking out over the city", "Nobody wanted to walk home alone.", { sort_order: 2 });
    await archive(e, {
      closing: "Nine people, one vampire, and not a single clove left over.",
      blocks: [
        { type: "poster", content: { layout: L("half") } },
        { type: "text", content: { layout: L("half", "end"), heading: "Why start here", body: "Because it's a hundred years old and still makes people pull their feet up onto the sofa.\n\nWe played it with no score at first. Ten minutes in, somebody started humming. By the second reel there was a spoon section." } },
        { type: "image", content: { layout: L("full"), mediaId: beam.id } },
        { type: "menu", content: { layout: L("small", "start", "left"), heading: "Garlic, mostly", items: [{ name: "Count Breadula", note: "Garlic bread, twice baked" }, { name: "The Bat Wing", note: "Smoky aubergine, burnt chilli" }, { name: "Blood type O", note: "Kokum, soda, black salt" }] } },
        { type: "image", content: { layout: L("half", "end", "right"), mediaId: lights.id } },
      ],
    });
  },
  async () => {
    const e = await screening({
      screening_number: 2, film_title: "The General", film_director: "Buster Keaton and Clyde Bruckman", film_year: 1926, edition: "Things that move",
      summary: "One man, one train, no stunt double.", event_date: saturday(-235), accent_color: "#c9431c", background_color: "#1f4a5e", status: "completed",
    }, "A black steam engine in front of an orange sun");
    const chairs = await media(e, "photo-chairs", "photo", "Rows of red, blue and yellow folding chairs facing a blank screen", "Half an hour before. Every chair from a different house.", { featured: true, sort_order: 1 });
    await archive(e, {
      closing: "We counted eleven gasps and one spilled drink. Good evening all round.",
      blocks: [
        { type: "poster", content: { layout: L("wide") } },
        { type: "quote", content: { layout: L("small", "end"), quote: "He really did that?", attribution: "Everyone, roughly every four minutes" } },
        { type: "image_text", content: { layout: L("full"), mediaId: chairs.id, side: "right", heading: "Bring your own chair", body: "We were six seats short, so the invitation said to bring one. We ended up with nineteen chairs, a beanbag and a very small stool.\n\nThe stool won a prize." } },
        { type: "text", content: { layout: L("half", "center"), collapsed: true, heading: "The model railway", body: "Somebody's uncle's train set ran around the snack table all night. It carried peanuts. It derailed twice." } },
      ],
    });
  },
  async () => {
    const e = await screening({
      screening_number: 3, film_title: "Man with a Movie Camera", film_director: "Dziga Vertov", film_year: 1929, edition: "City symphony",
      summary: "No plot, no actors, no title cards. Then we went out and filmed our own.", event_date: saturday(-170), accent_color: "#1746c9", background_color: "#f0e6d2", status: "completed",
    }, "A huge eye that is also a camera lens, crossed by diagonal bands");
    const chai = await media(e, "photo-chai", "photo", "Six glasses of chai steaming in a row", "Interval.", { featured: true, sort_order: 1 });
    await archive(e, {
      closing: "Fourteen one-minute films by midnight. Three of them were about the same dog.",
      blocks: [
        { type: "text", content: { layout: L("half"), heading: "A minute each", body: "After the film, everyone had an hour and a phone. One minute, no talking, somewhere within walking distance. Then we watched them all back to back." } },
        { type: "poster", content: { layout: L("half", "end") } },
        { type: "image", content: { layout: L("wide", "center", "left"), mediaId: chai.id } },
        { type: "divider", content: { caption: "Rule one was no filters. Rule two was no pigeons. Rule two did not hold." } },
      ],
    });
  },
  async () => {
    const e = await screening({
      screening_number: 4, film_title: "A Trip to the Moon", film_director: "Georges Méliès", film_year: 1902, edition: "Shorts night",
      summary: "Six very old short films, and dinner in the order a rocket would eat it.", event_date: saturday(-105), accent_color: "#b8344c", background_color: "#171b4a", status: "completed",
    }, "The moon with a rocket stuck in one eye, in a starry blue sky");
    const table = await media(e, "photo-table", "photo", "Four plates and small glasses on a wooden table, seen from above", "Course three, somewhere over the clouds.", { featured: true, sort_order: 1 });
    const cards = await media(e, "photo-cards", "photo", "Playing cards face up on green felt next to a bowl of peanuts", "Aces high, stakes low.", { sort_order: 2 });
    const shoes = await media(e, "photo-shoes", "photo", "Seven pairs of shoes on a red and cream tiled floor", "The guest list.", { featured: true, sort_order: 3 });
    const ticket = await media(e, "ephemera-ticket", "ephemera", "A yellow paper ticket that says admit one, and whoever they brought along", null, { sort_order: 4 });
    await archive(e, {
      closing: "11 people showed up. Nobody left hungry. A good evening.",
      blocks: [
        { type: "poster", content: { layout: L("small") } },
        { type: "text", content: { layout: L("half", "end"), heading: "Fourteen minutes long", body: "The film is over before the popcorn is. So we built an evening around it: five more shorts, a course of dinner between each, and a card game that got out of hand.\n\nSomebody asked if the moon was all right. We think about that a lot." } },
        { type: "divider", content: { mediaId: ticket.id } },
        { type: "gallery", content: { layout: L("full"), mediaIds: [table.id, cards.id, shoes.id] } },
        { type: "menu", content: { layout: L("small", "start", "left"), heading: "Flight menu", items: [{ name: "Launch", note: "Puffed rice, raw mango, green chilli" }, { name: "The Eye", note: "Labneh, beetroot, one olive, dead centre" }, { name: "Splashdown", note: "Tomato rasam, served in cups" }, { name: "Moon dust", note: "Coconut barfi, too much icing sugar" }], body: "Drinks: ginger beer, chai, water." } },
        { type: "quote", content: { layout: L("half", "end"), quote: "Is the moon all right?", attribution: "Table two" } },
      ],
    });
  },
  async () => {
    const e = await screening({
      screening_number: 5, film_title: "Metropolis", film_director: "Fritz Lang", film_year: 1927, edition: "Long one",
      summary: "Two and a half hours of the future, as seen from 1927. We had an interval and a sweepstake.", event_date: saturday(-45), accent_color: "#5a2a6e", background_color: "#f3b8c4", status: "completed",
    }, "A silver robot with rings of light around its head, above a purple city");
    const screen = await media(e, "photo-screen", "photo", "The backs of seven heads in front of a glowing screen", "Reel two. Nobody blinked.", { featured: true, sort_order: 1 });
    const score = await media(e, "ephemera-score", "ephemera", "A handwritten score sheet titled Who dies first", "The sweepstake. The sofa is still insufferable about it.", { featured: true, sort_order: 2 });
    await archive(e, {
      closing: "Sixteen came, fifteen stayed to the end, and one fell asleep and dreamed a better ending.",
      blocks: [
        { type: "image", content: { layout: L("full"), mediaId: screen.id } },
        { type: "poster", content: { layout: L("half") } },
        { type: "text", content: { layout: L("half", "end", "none", "clipping"), heading: "The future, reviewed", body: "Verdict from the floor: the video calls came true, the hats did not. The lifts are about right.\n\nWe stopped at the halfway mark for dinner and an argument about whether the robot was the most reasonable person in it." } },
        { type: "image", content: { layout: L("small", "center", "right"), mediaId: score.id } },
      ],
    });
  },
  () => screening({
    screening_number: 6, film_title: "Sherlock Jr.", film_director: "Buster Keaton", film_year: 1924, edition: "Films about films",
    summary: "A projectionist falls asleep on the job and walks straight into the film. 45 minutes long, so there's plenty of evening left.",
    description: "Buster Keaton plays a projectionist who wants to be a detective. He nods off, climbs into the screen, and the cuts start happening *to* him.\n\nIt's short, it's silent and it's the best joke about cinema anyone has made. Afterwards there's dinner, and then a detective game that uses the whole flat. Come with someone you trust. You won't by the end.\n\nDoors at 6:30. Film at 7. Food is included, and there's always something vegetarian.",
    event_date: saturday(28), booking_opens_at: new Date(Date.now() - 864e5).toISOString(),
    accent_color: "#ff6b35", background_color: "#0a6b61", ticket_price: 60000, capacity: 16, status: "booking_open",
    blocks: [{ type: "menu", content: { layout: L("small", "start", "left"), heading: "Likely suspects", items: [{ name: "The Alibi", note: "Something fried" }, { name: "Red Herring", note: "Not a herring. Not telling." }, { name: "Case Closed", note: "Chocolate, probably" }] } },
      { type: "quote", content: { layout: L("half", "end"), quote: "Bring a magnifying glass. Or a friend with good eyes.", attribution: "House rules" } }],
  }, "Nested picture frames in yellow, orange and cream, with a man in a flat hat stepping into the innermost one"),
  () => screening({
    screening_number: 7, film_title: "The Cabinet of Dr. Caligari", film_director: "Robert Wiene", film_year: 1920, edition: "Crooked",
    summary: "Nothing in this film has a right angle. Neither will the furniture.",
    description: "A sleepwalker, a fairground and a town painted by someone who had never met a straight line.\n\nWe're building a set. If you own a saw, write to us.",
    event_date: saturday(60), accent_color: "#7a3df0", background_color: "#c8f04b", ticket_price: 60000, capacity: 20, status: "published",
  }, "A black figure in a crooked street of green, black and violet"),
];
for (const job of jobs) await job();
console.log("Sample screenings added. Delete them from the admin before you launch.");
