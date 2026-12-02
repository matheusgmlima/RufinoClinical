import "server-only";
import { redirect } from "next/navigation";

import { createClient } from "@/lib/supabase/server";

export type SessionUser = { id: string; email: string };

/** Current user from the verified JWT, or null. */
export async function getSessionUser(): Promise<SessionUser | null> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) return null;
  return { id: claims.sub, email: typeof claims.email === "string" ? claims.email : "" };
}

/** For pages that need a signed-in user: sends everyone else to the login page. */
export async function requireUser(returnTo: string): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect(`/entrar?next=${encodeURIComponent(returnTo)}`);
  return user;
}

/**
 * Signed-in visitor for the store header: their first name, or "" when the profile has none.
 * Null for visitors who are not signed in.
 */
export async function getViewer(): Promise<{ firstName: string } | null> {
  const user = await getSessionUser();
  if (!user) return null;
  const supabase = await createClient();
  // RLS: the profile row is the user's own.
  const { data } = await supabase.from("profiles").select("full_name").eq("id", user.id).maybeSingle();
  const firstName = data?.full_name?.trim().split(/\s+/)[0] ?? "";
  return { firstName: firstName.slice(0, 24) };
}
