import { createClient } from "npm:@supabase/supabase-js@2.49.4";
import { createAdminUsersHandler } from "./handler.ts";

Deno.serve(
  createAdminUsersHandler({
    url: Deno.env.get("SUPABASE_URL") ?? "",
    anonKey: Deno.env.get("SUPABASE_ANON_KEY") ?? "",
    serviceRoleKey: Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
    allowedOrigins: (Deno.env.get("APP_ALLOWED_ORIGINS") ?? "")
      .split(",")
      .map((origin) => origin.trim())
      .filter(Boolean),
    createClient,
  }),
);
