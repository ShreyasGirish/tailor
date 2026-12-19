import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";

let browserClient: SupabaseClient | null = null;

/**
 * Returns a singleton Supabase browser client.
 * Prevents creating duplicate clients, auth listeners, or storage watchers
 * across React re-renders and route transitions.
 */
export function createClient(): SupabaseClient {
  if (typeof window !== "undefined" && browserClient) {
    return browserClient;
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !anonKey) {
    throw new Error(
      "Supabase environment variables are missing. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY in frontend/.env.local."
    );
  }

  const client = createBrowserClient(url, anonKey);
  if (typeof window !== "undefined") {
    browserClient = client;
  }
  return client;
}

/**
 * Checks whether Google OAuth is enabled in the configured Supabase project
 * before redirecting the browser away from the app.
 */
export async function isGoogleProviderEnabled(): Promise<boolean | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return null;

  try {
    const response = await fetch(`${url.replace(/\/+$/, "")}/auth/v1/settings`, {
      method: "GET",
      headers: { apikey: anonKey },
      cache: "no-store",
    });
    if (!response.ok) return null;
    const settings = (await response.json()) as {
      external?: { google?: boolean };
    };
    if (typeof settings.external?.google === "boolean") {
      return settings.external.google;
    }
    return null;
  } catch {
    return null;
  }
}
