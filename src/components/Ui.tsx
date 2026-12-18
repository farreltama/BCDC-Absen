import type { ReactNode } from 'react';
import type { AttendanceCode } from '../types/domain';
import { codeLabels, shortCodes } from '../utils/calendar';

/**
 * Manik kuota: satu manik per sesi paket. Terisi = sudah terpakai, cincin = sisa.
 * Hanya tampilan dari angka kuota dan sisa yang sudah ada; tidak menghitung ulang aturan kuota.
 */
export function QuotaBeads({ quota, remaining, label }: { quota: number; remaining: number; label?: string }) {
  if (!quota || quota < 1) return null;
  const used = Math.min(quota, Math.max(0, quota - remaining));
  const shown = Math.min(quota, 24);
  return (
    <span className="beads" role="img" aria-label={label ?? `Sisa ${remaining} dari ${quota} sesi`}>
      {Array.from({ length: shown }, (_, i) => (
        <span key={i} className={i < used ? 'bead used' : 'bead'} />
      ))}
      {quota > shown ? <span className="beads-more">+{quota - shown}</span> : null}
    </span>
  );
}

export function ServiceTag({ code }: { code?: string }) {
  if (!code) return null;
  return <span className="svc-tag">{code}</span>;
}

export function CodeChip({ code, pending = false }: { code: AttendanceCode; pending?: boolean }) {
  return (
    <span
      className={`code-chip code-${code}${pending ? ' pending' : ''}`}
      title={`${codeLabels[code]}${pending ? ', menunggu verifikasi' : ''}`}
    >
      {shortCodes[code]}
    </span>
  );
}

type Tone = 'neutral' | 'success' | 'warning' | 'danger' | 'info' | 'brand';

export function Badge({ tone = 'neutral', children }: { tone?: Tone; children: ReactNode }) {
  return <span className={`badge badge-${tone}`}>{children}</span>;
}

/** Tombol − dan + di sekitar isian angka. Nilai tetap dikirim lewat input aslinya. */
export function Stepper({
  value,
  onChange,
  min = 0,
  step = 1,
  label,
  children,
}: {
  value: string;
  onChange: (next: string) => void;
  min?: number;
  step?: number;
  label: string;
  children: ReactNode;
}) {
  const current = Number(value) || 0;
  return (
    <div className="stepper">
      <button
        type="button"
        aria-label={`Kurangi ${label}`}
        disabled={current - step < min}
        onClick={() => onChange(String(Math.max(min, current - step)))}
      >
        −
      </button>
      {children}
      <button type="button" aria-label={`Tambah ${label}`} onClick={() => onChange(String(current + step))}>
        +
      </button>
    </div>
  );
}
