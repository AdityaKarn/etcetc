import "server-only";
import { createClient } from "@supabase/supabase-js";
import { env } from "@/lib/env";

export const PUBLIC_TAG = "public-content";

/** Reads exactly what an anonymous visitor may read. Answers are cached for a minute. */
export const publicDb = () =>
  createClient(env.supabaseUrl, env.supabasePublishableKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (input, init) => fetch(input, { ...init, next: { revalidate: 60, tags: [PUBLIC_TAG] } }),
    },
  });
