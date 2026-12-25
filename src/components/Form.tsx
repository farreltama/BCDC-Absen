import { useState, type FormEvent, type ReactNode } from 'react';
import { useAction } from './Clinic';
import { Modal } from './Modal';

export const value = (f: FormData, key: string) => String(f.get(key) ?? '').trim();
export const rupiah = (n: number) =>
  new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(n);

export function ActionForm({
  children,
  save,
  done,
  label = 'Simpan',
  danger = false,
  quiet = false,
  disabled = false,
}: {
  children: ReactNode;
  /** Mengembalikan `false` berarti belum selesai: `done` tidak dipanggil. */
  save: (f: FormData) => Promise<unknown>;
  done: () => void;
  label?: string;
  danger?: boolean;
  /** Tombol sekunder. */
  quiet?: boolean;
  disabled?: boolean;
}) {
  const { run, busy, message } = useAction();
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    void run(async () => {
      if ((await save(f)) !== false) done();
    });
  }
  return (
    <form className="clinic-form" onSubmit={submit}>
      {children}
      {message && <p role="alert">{message}</p>}
      <button type="submit" className={danger ? 'primary danger' : quiet ? 'btn-secondary' : 'primary'} disabled={busy || disabled}>
        {busy ? 'Menyimpan…' : label}
      </button>
    </form>
  );
}

/** UUID stabil selama satu formulir, agar kirim ulang tidak menggandakan data. */
export const useSubmissionId = () => useState(() => crypto.randomUUID())[0];

export function FormModal({ title, onClose, ...form }: { title: string; onClose: () => void } & Parameters<typeof ActionForm>[0]) {
  return (
    <Modal title={title} onClose={onClose}>
      <ActionForm {...form} />
    </Modal>
  );
}
