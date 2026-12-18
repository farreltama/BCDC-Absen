import { useEffect, useState, useCallback, useSyncExternalStore, type ReactNode } from 'react';
import { uiError, years } from '../utils/ui';
import { MONTH_NAMES_ID } from '../utils/recap';
import { EmptyState, ErrorState, LoadingState } from './StateFeedback';

/** Periode dipakai bersama semua halaman (pemilih periode global): berpindah halaman tidak mengembalikan bulan. */
const periodStore = (() => {
  const today = new Date();
  let state = { year: today.getFullYear(), month: today.getMonth() + 1 };
  const listeners = new Set<() => void>();
  return {
    get: () => state,
    set(next: { year: number; month: number }) {
      if (next.year === state.year && next.month === state.month) return;
      state = next;
      listeners.forEach((l) => l());
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
})();

export function usePeriod() {
  const { year, month } = useSyncExternalStore(periodStore.subscribe, periodStore.get);
  const setMonth = (m: number) => periodStore.set({ year, month: m });
  const setYear = (y: number) => periodStore.set({ year: y, month });
  const billingMonth = year + '-' + String(month).padStart(2,'0');
  const picker = <div className="clinic-filters period-picker"><label>Bulan<select value={month} onChange={e=>setMonth(+e.target.value)}>
    {MONTH_NAMES_ID.map((name,i)=><option key={name} value={i+1}>{name}</option>)}</select></label>
    <label>Tahun<select value={year} onChange={e=>setYear(+e.target.value)}>{years().map(y=><option key={y}>{y}</option>)}</select></label></div>;
  return {year,month,billingMonth,picker};
}

export function useResource<T>(fetcher: () => Promise<T>) {
  const [version,setVersion] = useState(0);
  const [state,setState] = useState<{fetcher: typeof fetcher; version: number; value?: T; error?: string}>();
  useEffect(() => {
    let active = true;
    fetcher().then(value=>{ if(active) setState({fetcher,version,value}); })
      .catch(err=>{ if(active) setState({fetcher,version,error:uiError(err,'Data belum dapat dimuat.')}); });
    return () => { active = false; };
  },[fetcher,version]);
  const reload = useCallback(()=>setVersion(v=>v+1),[]);
  // Saat memuat ulang, data lama tetap tampil agar modal dan isian tidak hilang.
  const current = state?.fetcher === fetcher ? state : undefined;
  return {data:current?.value, reload, feedback:current?.error ? <ErrorState message={current.error} onRetry={reload}/> : !current ? <LoadingState message="Memuat data…"/> : null};
}

export function Intro({title,subtitle,children}: {title:string;subtitle?:ReactNode;children?:ReactNode}) {
  return <header className="page-intro"><div className="page-intro-text"><h1>{title}</h1>{subtitle && <p>{subtitle}</p>}</div>
    {children && <div className="page-intro-side">{children}</div>}</header>;
}
export function NoRows(){ return <EmptyState title="Belum ada data" description="Belum ada catatan untuk pilihan ini."/>; }

export function useAction() {
  const [busy,setBusy] = useState(false);
  const [message,setMessage] = useState('');
  async function run(work:()=>Promise<void>) {
    setBusy(true); setMessage('');
    try { await work(); } catch(err) {setMessage(uiError(err,'Perubahan belum tersimpan. Silakan coba lagi.'));} finally {setBusy(false);}
  }
  return {busy,run,message};
}
