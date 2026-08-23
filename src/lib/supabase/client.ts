"use client";

import { createBrowserClient } from "@supabase/ssr";
import { getSupabasePublicEnv } from "./config";

let browserClient: ReturnType<typeof createBrowserClient> | undefined;

export function createClient() {
  const { url, key } = getSupabasePublicEnv();

  browserClient ??= createBrowserClient(url, key);
  return browserClient;
}
