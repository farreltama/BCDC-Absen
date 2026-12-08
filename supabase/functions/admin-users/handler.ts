import type { createClient } from "npm:@supabase/supabase-js@2.49.4";
import { usernameToEmail, validateAdminUserAction } from "./validation.ts";

interface Dependencies {
  url: string;
  anonKey: string;
  serviceRoleKey: string;
  allowedOrigins: string[];
  createClient: typeof createClient;
}

export function createAdminUsersHandler(config: Dependencies) {
  return async (request: Request): Promise<Response> => {
    const origin = request.headers.get("origin");
    const headers = new Headers({
      "Content-Type": "application/json",
      Vary: "Origin",
      "Access-Control-Allow-Headers":
        "authorization, apikey, content-type, x-client-info",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Cache-Control": "no-store",
    });
    const respond = (status: number, payload: unknown) =>
      new Response(JSON.stringify(payload), { status, headers });
    if (origin && !config.allowedOrigins.includes(origin))
      return respond(403, {
        error: "Akses dari alamat aplikasi ini tidak diizinkan.",
      });
    if (origin) headers.set("Access-Control-Allow-Origin", origin);
    if (request.method === "OPTIONS")
      return new Response(null, { status: 204, headers });
    if (request.method !== "POST")
      return respond(405, { error: "Metode permintaan tidak diizinkan." });
    if (
      !config.url ||
      !config.anonKey ||
      !config.serviceRoleKey ||
      !config.allowedOrigins.length
    )
      return respond(503, {
        error: "Layanan akun belum dikonfigurasi. Hubungi pengelola.",
      });
    const authorization = request.headers.get("authorization") ?? "";
    if (!/^Bearer\s+\S+$/i.test(authorization))
      return respond(401, {
        error: "Sesi login berakhir. Silakan masuk kembali.",
      });
    try {
      const caller = config.createClient(config.url, config.anonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
        global: { headers: { Authorization: authorization } },
      });
      const { data: identity, error: identityError } =
        await caller.auth.getUser(authorization.replace(/^Bearer\s+/i, ""));
      if (identityError || !identity.user)
        return respond(401, {
          error: "Sesi login berakhir. Silakan masuk kembali.",
        });
      const { data: profile, error: profileError } = await caller
        .from("profiles")
        .select("id,role,is_active")
        .eq("id", identity.user.id)
        .single();
      if (profileError || !profile?.is_active || profile.role !== "admin")
        return respond(403, {
          error: "Anda tidak memiliki izin untuk mengelola akun.",
        });
      let action;
      try {
        action = validateAdminUserAction(await request.json());
      } catch (error) {
        return respond(400, {
          error:
            error instanceof SyntaxError
              ? "Permintaan tidak valid."
              : (error as Error).message,
        });
      }
      const admin = config.createClient(config.url, config.serviceRoleKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      if (action.action === "create_account") {
        const { data, error } = await admin.auth.admin.createUser({
          email: usernameToEmail(action.username),
          password: action.password,
          email_confirm: true,
        });
        if (error || !data.user)
          return respond(400, {
            error: /already|exists|registered/i.test(error?.message ?? "")
              ? "Username sudah digunakan. Pilih username lain."
              : "Pembuatan akun gagal. Periksa isian lalu coba lagi.",
          });
        const { data: created, error: insertError } = await admin
          .from("profiles")
          .insert({
            id: data.user.id,
            username: action.username,
            display_name: action.display_name,
            role: action.role,
            job_title: action.job_title,
            discipline: action.discipline,
            is_active: true,
          })
          .select("*")
          .single();
        if (insertError) {
          const { error: rollbackError } = await admin.auth.admin.deleteUser(
            data.user.id,
          );
          if (rollbackError)
            return respond(500, {
              error:
                "Profil gagal disimpan dan pemulihan akun belum selesai. Hubungi pengelola sebelum mencoba lagi.",
            });
          return respond(400, {
            error:
              insertError.code === "23505"
                ? "Username sudah digunakan. Pilih username lain."
                : "Profil gagal disimpan. Periksa isian lalu coba lagi.",
          });
        }
        return respond(200, { profile: created });
      }
      if (action.action === "reset_password") {
        const { data: target, error: targetError } = await caller
          .from("profiles")
          .select("id")
          .eq("id", action.user_id)
          .single();
        if (targetError || !target)
          return respond(404, { error: "Profil akun tidak ditemukan." });
        const { error } = await admin.auth.admin.updateUserById(
          action.user_id,
          { password: action.password },
        );
        if (error)
          return respond(400, {
            error: "Kata sandi gagal diperbarui. Periksa isian lalu coba lagi.",
          });
        return respond(200, { success: true });
      }
      // Use the caller JWT so database protections retain auth.uid(), including
      // self-deactivation and concurrent last-admin protection.
      const { data: updated, error } = await caller
        .from("profiles")
        .update({ is_active: action.is_active })
        .eq("id", action.user_id)
        .select("*")
        .single();
      if (error) {
        const message = error.message.includes("ADMIN_SELF_PROTECTED")
          ? "Anda tidak dapat menonaktifkan akun sendiri."
          : error.message.includes("LAST_ADMIN")
            ? "Minimal satu akun admin harus tetap aktif."
            : "Status akun gagal diperbarui. Muat ulang lalu coba lagi.";
        return respond(400, { error: message });
      }
      return respond(200, { profile: updated });
    } catch {
      return respond(500, {
        error:
          "Layanan akun sedang bermasalah. Coba lagi atau hubungi pengelola.",
      });
    }
  };
}
