// Memeriksa fixture golden penagihan (rumus dan vektor uji, spesifikasi Fase 3 bagian 4).
// Tes TypeScript dan tes database harus membaca berkas yang sama.
// Tanpa --require: berkas yang belum ada hanya memberi peringatan (dipakai sebelum fase3/database di-merge).
// Dengan --require: berkas wajib ada. Aktifkan setelah merge Database dan Back-end.
import { readFileSync, existsSync } from 'node:fs';

const path = 'tests/fixtures/billing-golden.json';
const required = process.argv.includes('--require');

if (!existsSync(path)) {
  const message = `${path} belum ada.`;
  if (required) {
    console.error(`${message} Mode --require aktif, build dihentikan.`);
    process.exit(1);
  }
  console.warn(`${message} Dilewati sampai fixture di-merge dari fase3/database.`);
  process.exit(0);
}

let data;
try {
  data = JSON.parse(readFileSync(path, 'utf8'));
} catch (error) {
  console.error(`${path} bukan JSON yang valid: ${error.message}`);
  process.exit(1);
}

// Format fixture: objek berisi bagian bernama (per_jam, accrual, ...). Setiap bagian berupa
// array kasus atau objek. Bagian kosong menandakan fixture rusak.
if (!data || typeof data !== 'object' || Array.isArray(data)) {
  console.error(`${path} harus berupa objek berisi bagian kasus uji.`);
  process.exit(1);
}

const sections = Object.entries(data).filter(([, v]) => v && typeof v === 'object');
const empty = sections.filter(([, v]) => (Array.isArray(v) ? v.length : Object.keys(v).length) === 0);
if (sections.length === 0 || empty.length > 0) {
  const names = empty.map(([k]) => k).join(', ');
  console.error(`${path} tidak memiliki bagian kasus uji${names ? ` (bagian kosong: ${names})` : ''}.`);
  process.exit(1);
}

const total = sections.reduce((n, [, v]) => n + (Array.isArray(v) ? v.length : 1), 0);
console.log(`${path} valid: ${sections.length} bagian, ${total} kasus uji.`);
