import { useState, type FormEvent } from 'react';
import { Check, Pencil } from 'lucide-react';
import { ErrorState } from './StateFeedback';
import { Modal } from './Modal';
import { codes, codeLabels } from '../utils/monthly';
import { uiError } from '../utils/ui';
import { formatDateId, formatMinutes } from '../utils/recap';
import { dataService } from '../services/dataService';
import type { AttendanceCode, Client, Profile, ServiceType, SessionWithDetails } from '../types/domain';

export function SessionActions({session:s, therapists,clients,serviceTypes,onChanged,onMessage}: {
  session:SessionWithDetails; therapists:Profile[]; clients:Client[]; serviceTypes:ServiceType[];
  onChanged:()=>void | Promise<void>; onMessage:(message:string|null)=>void;
}) {
  const [actionError,setActionError] = useState<string|null>(null);
  const [busyId,setBusyId] = useState<string|null>(null);
  const [confirming, setConfirming] = useState<SessionWithDetails | null>(null);
  // Edit modal state
  const [editing, setEditing] = useState<SessionWithDetails | null>(null);
  const [editTherapistId, setEditTherapistId] = useState('');
  const [editClientId, setEditClientId] = useState('');
  const [editServiceTypeId, setEditServiceTypeId] = useState('');
  const [editServiceDate, setEditServiceDate] = useState('');
  const [editCode,setEditCode] = useState<AttendanceCode>('hadir');
  const [note,setNote] = useState('');
  const [editDuration, setEditDuration] = useState('');

  function openEdit(session: SessionWithDetails) {
    setActionError(null);
    setEditing(session);
    setEditTherapistId(session.therapist_id);
    setEditClientId(session.client_id);
    setEditServiceTypeId(session.service_type_id);
    setEditServiceDate(session.service_date);
    setEditCode(session.attendance_code ?? 'hadir');
    setNote(session.admin_note ?? '');
    setEditDuration(String(session.duration_minutes));
  }

  async function handleSaveCorrection(e: FormEvent) {
    e.preventDefault();
    if (!editing) return;
    setActionError(null);

    const parsedDuration = Number(editDuration);
    if (!Number.isInteger(parsedDuration) || parsedDuration < (['izin','hangus'].includes(editCode) ? 0 : 1)) {
      setActionError('Periksa durasi dalam menit sesuai kode yang dipilih.');
      return;
    }

    setBusyId(editing.id);
    try {
      await dataService.correctSession({
        session_id: editing.id,
        attendance_code: editCode, admin_note: note.trim() || null,
        expected_updated_at: editing.updated_at,
        therapist_id: editTherapistId,
        client_id: editClientId,
        service_type_id: editServiceTypeId,
        service_date: editServiceDate,
        duration_minutes: parsedDuration,
      });
      setEditing(null);
      await onChanged();
    } catch (err) {
      if (/SESSION_CONFLICT/.test(String(err))) {
        setEditing(null);
        await onChanged();
      }
      const message = uiError(err, 'Gagal menyimpan koreksi.');
      setActionError(message); onMessage(message);
    } finally {
      setBusyId(null);
    }
  }

  async function handleVerify(session: SessionWithDetails) {
    setActionError(null);
    setBusyId(session.id);
    try {
      setConfirming(null);
      await dataService.verifySession(session.id, session.updated_at);
      await onChanged();
    } catch (err) {
      await onChanged();
      onMessage(uiError(err, 'Gagal memverifikasi sesi.'));
    } finally {
      setBusyId(null);
    }
  }

  return <>
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            disabled={busyId === s.id}
                            onClick={() => openEdit(s)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            Koreksi
                          </button>
                          <button
                            type="button"
                            disabled={busyId === s.id}
                            onClick={() => setConfirming(s)}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                          >
                            <Check className="h-3.5 w-3.5" />
                            {busyId === s.id ? 'Memproses...' : 'Verifikasi'}
                          </button>
                        </div>
      {confirming && <Modal title="Verifikasi sesi ini?" onClose={() => setConfirming(null)}>
        <dl className="session-summary">{Object.entries({
          Klien: confirming.client_name, Terapis: confirming.therapist_name, Layanan: confirming.service_type_name,
          Tanggal: formatDateId(confirming.service_date), Durasi: formatMinutes(confirming.duration_minutes),
          Kode: codeLabels[confirming.attendance_code ?? 'hadir'],
        }).map(([label,value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
        <p>Sesi menjadi hanya-baca setelah Anda memverifikasinya.</p>
        <button className="primary" onClick={() => void handleVerify(confirming)}>Ya, verifikasi sesi</button>
      </Modal>}
      {editing ? (
        <Modal title="Koreksi sesi" onClose={() => setEditing(null)}>
            <form onSubmit={handleSaveCorrection} className="space-y-4">
              {actionError ? <ErrorState message={actionError} /> : null}
              <div>
                <label className="block text-xs font-medium text-slate-700">Terapis</label>
                <select
                  aria-label="Terapis" required value={editTherapistId}
                  onChange={(e) => setEditTherapistId(e.target.value)}
                  className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  {therapists.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.display_name} {!t.is_active ? '(Nonaktif)' : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">Klien</label>
                <select
                  aria-label="Klien" required value={editClientId}
                  onChange={(e) => setEditClientId(e.target.value)}
                  className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} {!c.is_active ? '(Nonaktif)' : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">Jenis Layanan</label>
                <select
                  aria-label="Jenis Layanan" required value={editServiceTypeId}
                  onChange={(e) => setEditServiceTypeId(e.target.value)}
                  className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  {serviceTypes.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.name} {!st.is_active ? '(Nonaktif)' : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700">Tanggal Layanan</label>
                  <input
                    type="date"
                    aria-label="Tanggal Layanan" required value={editServiceDate}
                    onChange={(e) => setEditServiceDate(e.target.value)}
                    className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Durasi (menit)</label>
                  <input
                    type="number"
                    min={['izin','hangus'].includes(editCode) ? 0 : 1}
                    step={1}
                    aria-label="Durasi (menit)" required value={editDuration}
                    onChange={(e) => setEditDuration(e.target.value)}
                    className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <label className="clinic-field">Kode<select value={editCode} onChange={e=>setEditCode(e.target.value as AttendanceCode)}>{codes.map(c=><option key={c} value={c}>{codeLabels[c]}</option>)}</select></label>
              <label className="clinic-field">Catatan koreksi<textarea value={note} onChange={e=>setNote(e.target.value)}/></label>
              <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={busyId === editing.id}
                  className="rounded-lg bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
                >
                  {busyId === editing.id ? 'Menyimpan...' : 'Simpan Koreksi'}
                </button>
              </div>
            </form>
        </Modal>
      ) : null}
  </>;
}
