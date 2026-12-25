import { TriangleAlert } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { dataService } from '../services/dataService';
import { isKnownError } from '../services/errors';
import type { DeleteKind, DeletePreview } from '../types/domain';
import { deleteSummary, matchesDeleteName } from '../utils/deleteName';
import { ActionForm } from './Form';
import { Modal } from './Modal';

/**
 * Hapus permanen dalam dua langkah. Langkah 1: ketik nama. Data tanpa riwayat langsung terhapus.
 * Bila server menolak karena ada riwayat (HAS_HISTORY), langkah 2 merinci apa saja yang ikut hilang
 * dan meminta persetujuan sekali lagi. Menonaktifkan tetap ditawarkan sebagai pilihan aman.
 */
export function DeleteDialog({
  what,
  kind,
  id,
  name,
  effect,
  historyNote,
  remove,
  deactivate,
  onClose,
  done,
}: {
  what: string;
  kind: DeleteKind;
  id: string;
  name: string;
  /** Apa yang ikut hilang bila data belum punya riwayat. */
  effect: string;
  /** Penjelasan tambahan pada langkah 2, misalnya apa yang tetap disimpan. */
  historyNote?: string;
  remove: () => Promise<void>;
  /** Kosong bila data sudah nonaktif. */
  deactivate?: () => Promise<unknown>;
  onClose: () => void;
  done: () => void;
}) {
  const [typed, setTyped] = useState('');
  const [history, setHistory] = useState<DeletePreview | null>(null);
  if (history)
    return (
      <Modal title={`Hapus ${name} beserta riwayatnya?`} onClose={onClose}>
        <HistoryConfirm
          preview={history}
          note={historyNote}
          remove={() => dataService.deleteWithHistory(kind, id)}
          done={done}
        >
          {deactivate && (
            <ActionForm label="Nonaktifkan saja" save={deactivate} done={done} quiet>
              <p>Ingin menyimpan riwayatnya? Data nonaktif tidak bisa dipakai lagi, tetapi catatannya tetap ada.</p>
            </ActionForm>
          )}
        </HistoryConfirm>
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
            setHistory(await dataService.getDeletePreview(kind, id));
            return false;
          }
        }}
        done={done}
      >
        <DangerNote>
          <strong>Data akan hilang selamanya dan tidak bisa dikembalikan.</strong> {effect}
        </DangerNote>
        <label>
          Ketik “{name}” untuk melanjutkan
          <input value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />
        </label>
      </ActionForm>
    </Modal>
  );
}

/** Langkah 2: rincian riwayat yang ikut hilang dan persetujuan ulang. */
export function HistoryConfirm({
  preview,
  note,
  remove,
  done,
  children,
}: {
  preview: DeletePreview;
  note?: string;
  remove: () => Promise<void>;
  done: () => void;
  children?: ReactNode;
}) {
  const [agreed, setAgreed] = useState(false);
  const { items, closed } = deleteSummary(preview);
  return (
    <>
      <ActionForm danger label="Ya, hapus beserta riwayatnya" disabled={!agreed} save={remove} done={done}>
        <DangerNote>
          <strong>{items.length > 0 ? 'Riwayat ini ikut hilang selamanya:' : 'Data ini pernah dipakai dan akan hilang selamanya.'}</strong>
          {items.length > 0 && (
            <ul>
              {items.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          )}
        </DangerNote>
        {closed && <p className="form-note">Laporan bulan yang sudah ditutup ikut berubah: {closed}.</p>}
        {note && <p>{note}</p>}
        <label>
          <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} /> Saya mengerti, data ini tidak bisa
          dikembalikan
        </label>
      </ActionForm>
      {children}
    </>
  );
}

function DangerNote({ children }: { children: ReactNode }) {
  return (
    <div className="danger-note">
      <TriangleAlert className="h-5 w-5" aria-hidden />
      <div>{children}</div>
    </div>
  );
}
