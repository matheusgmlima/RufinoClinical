import "server-only";
import { createClient } from "@supabase/supabase-js";

import { publicEnv } from "@/lib/env/public";

import type { Database } from "./database.types";

/**
 * Client with no session: reads exactly what a signed-out visitor can see (RLS as anon). For pages
 * that do not depend on who asks and can be cached, like the sitemap.
 */
export function createAnonClient() {
  return createClient<Database>(publicEnv.NEXT_PUBLIC_SUPABASE_URL, publicEnv.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
