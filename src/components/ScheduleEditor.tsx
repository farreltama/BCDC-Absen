import { useCallback, useState } from 'react';
import { dataService } from '../services/dataService';
import type { ClientPackage, PackageScheduleEntry, Profile, TherapistPackage } from '../types/domain';
import { datesForWeekday } from '../utils/calendar';
import { formatDateId } from '../utils/recap';
import { useAction, usePeriod, useResource } from './Clinic';
import { ActionForm, value } from './Form';
import { Modal } from './Modal';

const weekdays = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

/** Jadwal awal per paket: tanggal spesifik, isi massal, pindah, hapus (R4). */
export function ScheduleEditor({
  pkg,
  title,
  therapists,
  onClose,
  onChanged,
}: {
  pkg: TherapistPackage | ClientPackage;
  title: string;
  therapists: Profile[];
  onClose: () => void;
  onChanged: () => void;
}) {
  const { year, month, picker } = usePeriod();
  const { data, feedback, reload } = useResource(
    useCallback(() => dataService.listPackageSchedules({ packageId: pkg.id }), [pkg.id]),
  );
  const [moving, setMoving] = useState<PackageScheduleEntry | null>(null);
  const { run, busy, message } = useAction();
  const changed = () => {
    setMoving(null);
    reload();
    onChanged();
  };
  const name = (id: string) => therapists.find((t) => t.id === id)?.display_name ?? 'Terapis';

  return (
    <Modal title={`Jadwal awal · ${title}`} onClose={onClose}>
      {feedback}
      {data && (
        <>
          <p>
            Terjadwal {data.length}/{pkg.quota}
          </p>
          {data.map((entry) => (
            <article key={entry.id} className="clinic-item">
              <strong>{formatDateId(entry.scheduled_date)}</strong>
              <p>
                {name(entry.therapist_id)} · {entry.duration_minutes} menit
                {entry.moved_from_date ? ` · dipindah dari ${formatDateId(entry.moved_from_date)}` : ''}
              </p>
              <div className="actions">
                <button type="button" onClick={() => setMoving(entry)}>
                  Pindah
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void run(async () => {
                      await dataService.removePackageSchedule(entry.id);
                      changed();
                    })
                  }
                >
                  Hapus
                </button>
              </div>
            </article>
          ))}
          {message && <p role="alert">{message}</p>}
          {moving ? (
            <ActionForm
              label="Pindahkan jadwal"
              save={(f) =>
                dataService.movePackageSchedule({
                  schedule_id: moving.id,
                  new_date: value(f, 'date'),
                  expected_updated_at: moving.updated_at,
                })
              }
              done={changed}
            >
              <label>
                Tanggal baru untuk {formatDateId(moving.scheduled_date)}
                <input type="date" name="date" required />
              </label>
            </ActionForm>
          ) : (
            <>
              <h3 className="mt-4 font-semibold">Tambah jadwal</h3>
              {picker}
              <ActionForm
                label="Tambah ke jadwal"
                save={(f) => {
                  const date = value(f, 'date');
                  const dates = date ? [date] : datesForWeekday(year, month, Number(value(f, 'weekday')));
                  return dataService.bulkCreatePackageSchedules({
                    package_id: pkg.id,
                    therapist_id: value(f, 'therapist'),
                    duration_minutes: Number(value(f, 'duration')),
                    dates: dates.slice(0, Math.max(0, pkg.quota - data.length) || dates.length),
                  });
                }}
                done={changed}
              >
                <label>
                  Terapis
                  <select name="therapist" required defaultValue="">
                    <option value="">Pilih terapis</option>
                    {therapists
                      .filter((t) => t.is_active)
                      .map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.display_name}
                        </option>
                      ))}
                  </select>
                </label>
                <label>
                  Durasi (menit)
                  <input type="number" name="duration" min={1} required defaultValue={pkg.duration_minutes ?? 60} />
                </label>
                <label>
                  Setiap hari (pada bulan di atas)
                  <select name="weekday">
                    {weekdays.map((d, i) => (
                      <option key={d} value={i + 1}>
                        {d}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Atau satu tanggal saja
                  <input type="date" name="date" />
                </label>
              </ActionForm>
            </>
          )}
        </>
      )}
    </Modal>
  );
}
