// Gives someone a login for /admin.
//   npm run admin:create -- you@example.com "Your Name" [admin|editor]
// Prints a one-time password. Change it from the admin's Account page after signing in.
import { randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const [email, name, role = "admin"] = process.argv.slice(2);
if (!email?.includes("@") || !["admin", "editor"].includes(role)) {
  console.error('Usage: npm run admin:create -- you@example.com "Your Name" [admin|editor]');
  process.exit(1);
}
const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
const password = process.env.ADMIN_PASSWORD ?? randomBytes(12).toString("base64url");
const { data, error } = await db.auth.admin.createUser({ email, password, email_confirm: true });
if (error) { console.error(error.message); process.exit(1); }
const { error: profileError } = await db.from("profiles").insert({ id: data.user.id, email, display_name: name ?? null, role });
if (profileError) { console.error(profileError.message); process.exit(1); }
console.log(`${role} created: ${email}\nPassword: ${password}`);
