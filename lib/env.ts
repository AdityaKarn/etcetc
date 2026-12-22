import "server-only";

/** Server-side settings. Nothing here may be imported by a client component. */
export const env = {
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
  supabasePublishableKey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "",
  supabaseSecretKey: process.env.SUPABASE_SECRET_KEY ?? "",
  razorpayKeyId: process.env.RAZORPAY_KEY_ID ?? "",
  razorpayKeySecret: process.env.RAZORPAY_KEY_SECRET ?? "",
  razorpayWebhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET ?? "",
  /** Only changed by the automated tests, which run a stand-in Razorpay. */
  razorpayApi: process.env.RAZORPAY_API_BASE ?? "https://api.razorpay.com/v1",
  resendApiKey: process.env.RESEND_API_KEY ?? "",
  resendApi: process.env.RESEND_API_BASE ?? "https://api.resend.com",
  emailFrom: process.env.EMAIL_FROM ?? "",
  cronSecret: process.env.CRON_SECRET ?? "",
  holdMinutes: Math.min(60, Math.max(3, Number(process.env.BOOKING_HOLD_MINUTES ?? 10) || 10)),
  /** Booking stays off until this is set to "true" on purpose. */
  bookingsEnabled: process.env.BOOKINGS_ENABLED === "true",
};

export const hasSupabase = Boolean(env.supabaseUrl && env.supabasePublishableKey);
export const canTakeBookings = Boolean(
  env.bookingsEnabled && env.supabaseSecretKey && env.razorpayKeyId && env.razorpayKeySecret && env.razorpayWebhookSecret,
);
