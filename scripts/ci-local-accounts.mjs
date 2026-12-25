// Membuat akun Auth uji di Supabase LOKAL untuk job CI confidentiality-local.
// Hanya untuk stack lokal (`supabase start`). Jangan jalankan terhadap proyek hosted.
// Username mengikuti docs/PHASE3_SEED.md; email dibentuk sama seperti
// supabase/functions/admin-users/validation.ts (usernameToEmail).
// Profil dan data dibuat oleh seed Fase 3 yang mencari akun ini lewat email.
//
// Masukan: API_URL, SERVICE_ROLE_KEY (dari `supabase status -o env`).
// Keluaran: baris QA_* ke $GITHUB_ENV (atau stdout bila tidak di CI).
import { randomBytes } from 'node:crypto';
import { appendFileSync } from 'node:fs';

const apiUrl = process.env.API_URL ?? '';
const serviceKey = process.env.SERVICE_ROLE_KEY ?? '';
if (!/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(apiUrl.replace(/\/+$/, ''))) {
  console.error('API_URL harus Supabase lokal (http://127.0.0.1 atau localhost). Dibatalkan.');
  process.exit(1);
}
if (!serviceKey) {
  console.error('SERVICE_ROLE_KEY lokal tidak ada.');
  process.exit(1);
}

export function usernameToEmail(value) {
  const username = value.trim().toLowerCase();
  const encoded = Array.from(username, (c) => c.charCodeAt(0).toString(16)).join('');
  return `${encoded}@accounts.bcdc.invalid`;
}

const usernames = ['seed.admin', 'seed.finance', 'seed.terapis-a', 'seed.terapis-b', 'seed.resign', 'ci.hapus'];
const password = randomBytes(24).toString('base64url');

for (const username of usernames) {
  const res = await fetch(`${apiUrl.replace(/\/+$/, '')}/auth/v1/admin/users`, {
    method: 'POST',
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ email: usernameToEmail(username), password, email_confirm: true }),
  });
  if (!res.ok) {
    console.error(`Gagal membuat ${username}: HTTP ${res.status}`);
    process.exit(1);
  }
  console.log(`akun lokal dibuat: ${username}`);
}

const lines = [
  `QA_THERAPIST_EMAIL=${usernameToEmail('seed.terapis-a')}`,
  `QA_THERAPIST_PASSWORD=${password}`,
  `QA_INACTIVE_EMAIL=${usernameToEmail('seed.resign')}`,
  `QA_INACTIVE_PASSWORD=${password}`,
];
if (process.env.GITHUB_ENV) {
  console.log(`::add-mask::${password}`);
  appendFileSync(process.env.GITHUB_ENV, lines.join('\n') + '\n');
} else {
  console.log('GITHUB_ENV tidak ada; nilai QA_* tidak ditulis ke mana pun.');
}
