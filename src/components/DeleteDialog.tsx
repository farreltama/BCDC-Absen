import { TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { isKnownError } from '../services/errors';
import { matchesDeleteName } from '../utils/deleteName';
import { ActionForm } from './Form';
import { Modal } from './Modal';

/**
 * Hapus permanen untuk data yang belum pernah dipakai. Server yang memutuskan: bila data punya riwayat,
 * penghapusan ditolak (HAS_HISTORY) dan dialog menawarkan Nonaktifkan sebagai gantinya.
 */
export function DeleteDialog({
  what,
  name,
  effect,
  remove,
  deactivate,
  onClose,
  done,
}: {
  what: string;
  name: string;
  /** Apa yang ikut hilang bila penghapusan berhasil. */
  effect: string;
  remove: () => Promise<void>;
  /** Kosong bila data sudah nonaktif. */
  deactivate?: () => Promise<unknown>;
  onClose: () => void;
  done: () => void;
}) {
  const [typed, setTyped] = useState('');
  const [blocked, setBlocked] = useState(false);
  if (blocked)
    return (
      <Modal title={`${name} tidak bisa dihapus`} onClose={onClose}>
        <ActionForm label={deactivate ? 'Nonaktifkan saja' : 'Tutup'} save={async () => deactivate?.()} done={deactivate ? done : onClose}>
          <p className="form-note">
            {what} ini sudah punya riwayat (misalnya paket, sesi, jadwal, atau pembayaran). Bila dihapus, catatan absensi dan keuangan
            ikut rusak.
          </p>
          <p>
            {deactivate
              ? 'Nonaktifkan saja: tidak bisa dipakai lagi, tetapi riwayatnya tetap tersimpan.'
              : 'Data ini sudah nonaktif, jadi tidak bisa dipakai lagi. Riwayatnya tetap tersimpan.'}
          </p>
        </ActionForm>
      </Modal>
    );
  return (
    <Modal title={`Hapus ${what.toLowerCase()} · ${name}`} onClose={onClose}>
      <ActionForm
        danger
        label="Hapus permanen"
        disabled={!matchesDeleteName(typed, name)}
        save={async () => {
          try {
            await remove();
          } catch (error) {
            if (!isKnownError(error, 'HAS_HISTORY')) throw error;
            setBlocked(true);
            return false;
          }
        }}
        done={done}
      >
        <div className="danger-note">
          <TriangleAlert className="h-5 w-5" aria-hidden />
          <p>
            <strong>Data akan hilang selamanya dan tidak bisa dikembalikan.</strong> {effect}
          </p>
        </div>
        <label>
          Ketik “{name}” untuk melanjutkan
          <input value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />
        </label>
      </ActionForm>
    </Modal>
  );
}
