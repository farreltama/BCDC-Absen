// Uji kerahasiaan Fase 3 (R12): akun terapis tidak boleh melihat nominal rupiah.
// Read-only: GET ke PostgREST, permintaan login, dan POST ke RPC report_* saja (fungsi laporan
// bersifat stable dan hanya untuk admin/finance; harus ditolak untuk terapis dan anon).
// RPC lain tidak dipanggil karena bisa mengubah data; namanya dicatat untuk ditinjau manual.
//
// Variabel lingkungan (jangan ditulis di chat atau dicommit):
//   QA_SUPABASE_URL, QA_SUPABASE_PUBLISHABLE_KEY
//   QA_THERAPIST_EMAIL, QA_THERAPIST_PASSWORD
//   QA_INACTIVE_EMAIL, QA_INACTIVE_PASSWORD   (opsional: akun terapis yang dinonaktifkan)
//
// Jalankan: node scripts/confidentiality-check.mjs
// Keluar dengan kode 1 bila ada temuan atau konfigurasi kurang.

const env = process.env;
const base = (env.QA_SUPABASE_URL ?? '').replace(/\/+$/, '');
const key = env.QA_SUPABASE_PUBLISHABLE_KEY ?? '';
const findings = [];
const notes = [];

if (!base || !key || !env.QA_THERAPIST_EMAIL || !env.QA_THERAPIST_PASSWORD) {
  console.error('Variabel QA_* belum lengkap. Lihat komentar di atas skrip.');
  process.exit(1);
}

// Kunci kolom yang menandakan nominal uang. Kunci berakhiran _minutes (menit overtime) diizinkan.
const MONEY_KEY = /(price|harga|tarif|rate|fee|amount|nominal|payment|bayar|tagihan|invoice|piutang|kas|pendapatan|revenue|receivable|deferred|akrual|selisih|value|nilai)/i;
const ALLOWED_KEY = /_minutes$|^duration_minutes$/i;
const MONEY_TEXT = /Rp\s?\d[\d.,]*/i;

async function http(path, { token, method = 'GET', body } = {}) {
  const headers = { apikey: key, Accept: 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body) headers['Content-Type'] = 'application/json';
  const res = await fetch(base + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
  const text = await res.text();
  let json = null;
  try { json = text ? JSON.parse(text) : null; } catch { /* bukan JSON */ }
  return { status: res.status, text, json };
}

async function signIn(email, password) {
  const r = await http('/auth/v1/token?grant_type=password', {
    method: 'POST', body: { email, password },
  });
  return r.status === 200 && r.json?.access_token ? r.json.access_token : null;
}

function scan(label, value, path = '') {
  if (Array.isArray(value)) return value.forEach((v, i) => scan(label, v, `${path}[${i}]`));
  if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) {
      if (MONEY_KEY.test(k) && !ALLOWED_KEY.test(k) && v !== null) {
        findings.push(`${label}: kolom "${path}${k}" berisi nilai (${typeof v})`);
      }
      scan(label, v, `${path}${k}.`);
    }
  }
}

// Path root "/" adalah dokumen OpenAPI, bukan tabel. Ikut dipindai, ia menghasilkan temuan palsu
// (nama kolom dan definisi dibaca sebagai nilai). Hanya path tabel/view yang diperiksa.
function listPaths(spec) {
  const paths = Object.keys(spec?.paths ?? {});
  return {
    tables: paths.filter((p) => p !== '/' && !p.startsWith('/rpc/')).map((p) => p.slice(1)),
    rpcs: paths.filter((p) => p.startsWith('/rpc/')).map((p) => p.slice(5)),
  };
}

// RPC laporan (report_*) bersifat read-only dan hanya untuk admin/finance. Skrip memanggilnya sebagai
// terapis, profil nonaktif, dan anon, lalu mengharuskan semuanya ditolak. Fungsi selain report_* tidak
// pernah dipanggil karena bisa mengubah data. Bila suatu hari ada report_* yang memang boleh dibaca
// terapis, daftarkan namanya di sini supaya tidak dianggap kebocoran.
const THERAPIST_ALLOWED_REPORTS = new Set([]);
// "JWT expired" dan sejenisnya sengaja tidak dihitung sebagai penolakan: itu masalah token, bukan hak akses.
const DENIED_TEXT = /FORBIDDEN|permission denied|42501|not authorized/i;

/** Mengisi argumen wajib dari skema OpenAPI. Mengembalikan null bila ada argumen wajib yang tak dikenal. */
function sampleArgs(operation) {
  const schema = operation?.post?.parameters?.[0]?.schema;
  const props = schema?.properties ?? {};
  const required = schema?.required ?? [];
  const args = {};
  for (const name of required) {
    const p = props[name] ?? {};
    if (p.format === 'date') args[name] = '2026-12-01';
    else if (p.format === 'uuid') args[name] = '00000000-0000-4000-8000-000000000000';
    else if (p.type === 'integer') args[name] = 1;
    else return null;
  }
  return args;
}

async function checkReportRpcs(label, token, spec, expected) {
  const paths = spec?.paths ?? {};
  const names = Object.keys(paths).filter((p) => p.startsWith('/rpc/report_')).map((p) => p.slice(5));
  let tested = 0, denied = 0;
  for (const name of names) {
    if (THERAPIST_ALLOWED_REPORTS.has(name)) continue;
    const args = sampleArgs(paths[`/rpc/${name}`]);
    if (args === null) { notes.push(`${label}: ${name} dilewati (argumen wajib tidak dikenal)`); continue; }
    const r = await http(`/rest/v1/rpc/${name}`, { token, method: 'POST', body: args });
    tested++;
    if (r.status >= 200 && r.status < 300) findings.push(`${label}: RPC ${name} dijawab HTTP ${r.status} (seharusnya ditolak)`);
    else if ([401, 403].includes(r.status) || DENIED_TEXT.test(r.text)) denied++;
    else findings.push(`${label}: RPC ${name} -> HTTP ${r.status} tanpa penolakan yang jelas. TIDAK MEYAKINKAN`);
  }
  notes.push(`${label}: ${tested} RPC laporan dipanggil, ${denied} ditolak.`);
  if (expected && tested === 0) findings.push(`${label}: tidak ada RPC laporan yang bisa diuji. TIDAK MEYAKINKAN`);
  return names;
}

// 1. Anon: tanpa login, tidak boleh ada baris data yang terbaca.
const anonSpec = await http('/rest/v1/', { token: null });
// Tanpa daftar path yang sah, "0 tabel" bisa berarti permintaan gagal. Itu bukan bukti aman.
if (anonSpec.status !== 200 || !anonSpec.json?.paths) {
  findings.push(`anon: daftar tabel tidak terbaca (HTTP ${anonSpec.status}). Uji anon TIDAK MEYAKINKAN`);
}
const anon = listPaths(anonSpec.json);
for (const t of anon.tables) {
  const r = await http(`/rest/v1/${t}?select=*&limit=5`);
  if (r.status === 200 && Array.isArray(r.json) && r.json.length > 0) {
    findings.push(`anon: tabel/view "${t}" mengembalikan ${r.json.length} baris`);
  }
}
notes.push(`anon: ${anon.tables.length} tabel/view diperiksa.`);

// 2. Terapis: telusuri semua tabel/view yang terlihat dan cari nominal.
let therapistSpec = null;
const therapistToken = await signIn(env.QA_THERAPIST_EMAIL, env.QA_THERAPIST_PASSWORD);
if (!therapistToken) {
  findings.push('terapis: login gagal, pemeriksaan terapis tidak bisa dilakukan');
} else {
  const spec = await http('/rest/v1/', { token: therapistToken });
  const { tables, rpcs } = listPaths(spec.json);
  let rowsSeen = 0;
  for (const t of tables) {
    const r = await http(`/rest/v1/${t}?select=*&limit=100`, { token: therapistToken });
    if (r.status !== 200) { notes.push(`terapis: ${t} -> HTTP ${r.status} (ditolak, baik)`); continue; }
    if (Array.isArray(r.json)) rowsSeen += r.json.length;
    scan(`terapis/${t}`, r.json);
    if (MONEY_TEXT.test(r.text)) findings.push(`terapis/${t}: teks berformat "Rp" ditemukan`);
  }
  notes.push(`terapis: ${tables.length} tabel/view diperiksa, ${rowsSeen} baris terbaca.`);
  // Tanpa satu baris pun, uji ini tidak membuktikan apa-apa (profil atau seed belum terhubung).
  if (tables.length === 0 || rowsSeen === 0) {
    findings.push('terapis: tidak ada data yang terbaca. Uji TIDAK MEYAKINKAN; periksa profil, penugasan, dan seed');
  }
  const others = rpcs.filter((n) => !n.startsWith('report_'));
  if (others.length) notes.push(`RPC non-laporan (tidak dipanggil, tinjau manual): ${others.join(', ')}`);
  const reportNames = await checkReportRpcs('terapis', therapistToken, spec.json, true);
  // Anon memanggil nama yang sama. Spesifikasi anon tidak memuatnya, jadi argumen diambil dari spesifikasi terapis.
  let anonDenied = 0, anonTested = 0;
  for (const name of reportNames) {
    if (THERAPIST_ALLOWED_REPORTS.has(name)) continue;
    const args = sampleArgs(spec.json?.paths?.[`/rpc/${name}`]);
    if (args === null) continue;
    anonTested++;
    const r = await http(`/rest/v1/rpc/${name}`, { token: null, method: 'POST', body: args });
    if (r.status >= 200 && r.status < 300) findings.push(`anon: RPC ${name} dijawab HTTP ${r.status} (seharusnya ditolak)`);
    else if ([401, 403, 404].includes(r.status) || DENIED_TEXT.test(r.text)) anonDenied++;
    else findings.push(`anon: RPC ${name} -> HTTP ${r.status} tanpa penolakan yang jelas. TIDAK MEYAKINKAN`);
  }
  notes.push(`anon: ${anonTested} RPC laporan dipanggil, ${anonDenied} ditolak.`);
  therapistSpec = spec.json;
}

// 3. Profil nonaktif: login ditolak atau tidak memberi data.
if (env.QA_INACTIVE_EMAIL && env.QA_INACTIVE_PASSWORD) {
  const token = await signIn(env.QA_INACTIVE_EMAIL, env.QA_INACTIVE_PASSWORD);
  if (token) {
    const r = await http('/rest/v1/sessions?select=*&limit=5', { token });
    if (r.status === 200 && Array.isArray(r.json) && r.json.length > 0) {
      findings.push('profil nonaktif: masih bisa membaca data');
    }
    if (therapistSpec) await checkReportRpcs('profil nonaktif', token, therapistSpec, false);
  }
  notes.push('profil nonaktif: diperiksa.');
} else {
  notes.push('profil nonaktif: dilewati (QA_INACTIVE_* tidak diisi).');
}

for (const n of notes) console.log(`- ${n}`);
if (findings.length) {
  console.error(`\n${findings.length} temuan:`);
  for (const f of findings) console.error(`  ! ${f}`);
  process.exit(1);
}
console.log('\nTidak ada kebocoran nominal yang terdeteksi oleh skrip ini.');
