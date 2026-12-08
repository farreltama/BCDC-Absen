// Vercel calls this before building. Local builds and CI can run without a hosted project.
const url = process.env.VITE_SUPABASE_URL?.trim() ?? '';
const key = process.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() ?? '';
const isBranchDemo = process.env.VERCEL_ENV === 'preview' &&
  process.env.VERCEL_GIT_COMMIT_REF === 'demo-fase2' &&
  process.env.VITE_ENABLE_DEMO === 'true';

function isProjectUrl(value) {
  try {
    const parsed = new URL(value);
    return /^https:\/\//i.test(value) && parsed.hostname.includes('.') &&
      !parsed.username && !parsed.password && parsed.href === parsed.origin + '/';
  } catch {
    return false;
  }
}

function isPublicKey(value) {
  if (/^sb_publishable_[A-Za-z0-9_-]{20,}$/.test(value)) return true;

  // Existing projects may use Supabase's legacy anon JWT as the public key.
  const jwt = value.split('.');
  if (jwt.length !== 3 || !jwt.every(part => /^[A-Za-z0-9_-]+$/.test(part))) return false;
  try {
    const decode = part => JSON.parse(Buffer.from(part, 'base64url').toString('utf8'));
    return decode(jwt[0]).alg === 'HS256' && decode(jwt[1]).role === 'anon' &&
      Buffer.from(jwt[2], 'base64url').length === 32;
  } catch {
    return false;
  }
}

const errors = [];
if (!isBranchDemo && !isProjectUrl(url)) errors.push('VITE_SUPABASE_URL harus berisi origin HTTPS proyek Supabase.');
if (!isBranchDemo && !isPublicKey(key)) errors.push('VITE_SUPABASE_PUBLISHABLE_KEY harus berisi publishable key Supabase atau JWT anon lama.');

if (errors.length) {
  console.error(errors.join('\n'));
  console.error('Periksa Environment Variables untuk target deployment ini di Vercel, lalu build ulang.');
  process.exitCode = 1;
}
