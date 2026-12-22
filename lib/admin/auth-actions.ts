"use server";
import { redirect } from "next/navigation";
import type { FormState } from "@/lib/admin/util";
import { requireStaff } from "@/lib/auth";
import { sessionDb } from "@/lib/supabase/session";

export async function signIn(_: FormState, f: FormData): Promise<FormState> {
  const db = await sessionDb();
  const { data, error } = await db.auth.signInWithPassword({ email: String(f.get("email") ?? ""), password: String(f.get("password") ?? "") });
  if (error) return { error: error.status === 429 ? "Too many tries. Wait a few minutes." : "That email and password don't match." };
  const { data: profile } = await db.from("profiles").select("role").eq("id", data.user.id).maybeSingle();
  if (!profile) {
    await db.auth.signOut();
    return { error: "That account isn't set up for the admin." };
  }
  redirect(profile.role === "admin" ? "/admin" : "/admin/archive");
}
export async function signOut() {
  await (await sessionDb()).auth.signOut();
  redirect("/admin/login");
}
export async function changePassword(_: FormState, f: FormData): Promise<FormState> {
  await requireStaff();
  const password = String(f.get("password") ?? "");
  if (password.length < 12) return { error: "Use at least 12 characters." };
  if (password !== f.get("again")) return { error: "Those two don't match." };
  const { error } = await (await sessionDb()).auth.updateUser({ password });
  return error ? { error: error.message } : { ok: "Password changed." };
}
