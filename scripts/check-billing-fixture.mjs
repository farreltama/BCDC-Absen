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

const cases = Array.isArray(data) ? data : data.cases;
if (!Array.isArray(cases) || cases.length === 0) {
  console.error(`${path} harus berisi array kasus uji (atau properti "cases") yang tidak kosong.`);
  process.exit(1);
}

console.log(`${path} valid: ${cases.length} kasus uji.`);
