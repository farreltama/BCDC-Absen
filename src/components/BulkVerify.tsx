import { useState } from 'react';
import { CheckCheck } from 'lucide-react';
import { dataService } from '../services/dataService';
import { uiError } from '../utils/ui';
import type { TherapistSession } from '../types/domain';

/** Verifies the plain pending sessions one by one with the normal RPC. Flagged sessions stay for manual review. */
export function BulkVerify({ sessions, flagged, done }: { sessions: TherapistSession[]; flagged: number; done: () => void }) {
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: number; failed: string[] } | null>(null);
  if (sessions.length === 0 && !result) return null;

  async function run() {
    setBusy(true);
    const failed: string[] = [];
    let ok = 0;
    for (const s of sessions) {
      try {
        await dataService.verifySessionV3({ session_id: s.id, expected_updated_at: s.updated_at, overtime_billed: false });
        ok += 1;
      } catch (err) {
        failed.push(uiError(err, 'Sesi belum dapat diverifikasi.'));
      }
    }
    setBusy(false);
    setConfirm(false);
    setResult({ ok, failed });
    done();
  }

  return (
    <div className="clinic-item bulk-verify">
      {sessions.length > 0 && (
        <>
          <p className="card-title">{sessions.length} sesi biasa siap diverifikasi</p>
          <p className="card-meta">
            Tanpa kelebihan menit, Ganti sudah tertaut, dan bulan belum ditutup.
            {flagged > 0 && ` ${flagged} sesi lain perlu dicek satu per satu.`}
          </p>
          {!confirm ? (
            <div className="actions">
              <button type="button" className="primary" onClick={() => setConfirm(true)}>
                <CheckCheck className="h-4 w-4" aria-hidden /> Verifikasi {sessions.length} sesi
              </button>
            </div>
          ) : (
            <div className="actions" role="group" aria-label="Konfirmasi verifikasi massal">
              <button type="button" className="primary" disabled={busy} onClick={() => void run()}>
                {busy ? 'Memverifikasi…' : `Ya, verifikasi ${sessions.length} sesi`}
              </button>
              <button type="button" disabled={busy} onClick={() => setConfirm(false)}>
                Batal
              </button>
            </div>
          )}
        </>
      )}
      {result && (
        <div role="status">
          <p>{result.ok} sesi terverifikasi.</p>
          {result.failed.length > 0 && (
            <p role="alert">
              {result.failed.length} sesi gagal: {[...new Set(result.failed)].join('; ')}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
