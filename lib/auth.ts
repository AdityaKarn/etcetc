import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { sessionDb } from "@/lib/supabase/session";

export type Staff = { id: string; email: string; name: string; role: "admin" | "editor" };

export const getStaff = cache(async (): Promise<Staff | null> => {
  const db = await sessionDb();
  const { data } = await db.auth.getClaims();
  const id = data?.claims?.sub;
  if (!id) return null;
  const { data: profile } = await db.from("profiles").select("id, email, display_name, role").eq("id", id).maybeSingle();
  return profile ? { id: profile.id, email: profile.email, name: profile.display_name ?? profile.email, role: profile.role } : null;
});

/** Call at the top of every admin page and action. */
export async function requireStaff() {
  const staff = await getStaff();
  if (!staff) redirect("/admin/login");
  return staff;
}

export async function requireAdmin() {
  const staff = await requireStaff();
  if (staff.role !== "admin") redirect("/admin/archive");
  return staff;
}
