export const USERNAME_PATTERN = /^[a-z0-9._-]{3,32}$/;

export function normalizeUsername(value: unknown): string {
  if (typeof value !== "string") throw new Error("Username wajib diisi.");
  const username = value.trim().toLowerCase();
  if (!USERNAME_PATTERN.test(username)) {
    throw new Error(
      "Username harus 3–32 karakter berupa huruf kecil, angka, titik, garis bawah, atau tanda hubung.",
    );
  }
  return username;
}

// Hex encoding keeps every allowed username valid as an email local part,
// including consecutive dots. The reserved .invalid domain never receives mail.
export function usernameToEmail(value: string): string {
  const username = normalizeUsername(value);
  const encoded = Array.from(username, (character) =>
    character.charCodeAt(0).toString(16),
  ).join("");
  return `${encoded}@accounts.bcdc.invalid`;
}

export function validatePassword(value: unknown): string {
  if (typeof value !== "string" || value.length < 8 || value.length > 256) {
    throw new Error("Kata sandi harus terdiri dari 8–256 karakter.");
  }
  return value;
}

function textField(
  value: unknown,
  label: string,
  required = false,
): string | null {
  if (value == null && !required) return null;
  if (
    typeof value !== "string" ||
    value.trim().length > 200 ||
    (required && !value.trim())
  ) {
    throw new Error(
      `${label} wajib berupa teks yang valid (maksimal 200 karakter).`,
    );
  }
  return value.trim() || null;
}

export type AdminUserAction =
  | {
      action: "create_account";
      username: string;
      password: string;
      display_name: string;
      role: "admin" | "terapis" | "finance";
      job_title: string | null;
      discipline: string | null;
    }
  | { action: "reset_password"; user_id: string; password: string }
  | { action: "set_active"; user_id: string; is_active: boolean };

export function validateAdminUserAction(value: unknown): AdminUserAction {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new Error("Permintaan tidak valid.");
  const input = value as Record<string, unknown>;
  if (input.action === "create_account") {
    if (!["admin", "terapis", "finance"].includes(String(input.role)))
      throw new Error("Peran akun tidak valid.");
    return {
      action: input.action,
      username: normalizeUsername(input.username),
      password: validatePassword(input.password),
      display_name: textField(input.display_name, "Nama", true)!,
      role: input.role as "admin" | "terapis" | "finance",
      job_title: textField(input.job_title, "Jabatan"),
      discipline: textField(input.discipline, "Bidang"),
    };
  }
  if (input.action !== "reset_password" && input.action !== "set_active")
    throw new Error("Tindakan tidak dikenali.");
  if (
    typeof input.user_id !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      input.user_id,
    )
  ) {
    throw new Error("ID akun tidak valid.");
  }
  if (input.action === "reset_password")
    return {
      action: input.action,
      user_id: input.user_id,
      password: validatePassword(input.password),
    };
  if (typeof input.is_active !== "boolean")
    throw new Error("Status aktif tidak valid.");
  return {
    action: input.action,
    user_id: input.user_id,
    is_active: input.is_active,
  };
}
