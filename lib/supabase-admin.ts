import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

// Server-only module. NEVER import this file into a client component.
export const adminDb = createClient(url, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false }
});
