import { useState } from 'react';
import { FileSpreadsheet } from 'lucide-react';
import { dataService } from '../services/dataService';
import { uiError } from '../utils/ui';

/** Admin only (P3). The writer is loaded on click so the main bundle does not grow. */
type Format = 'xlsx' | 'csv';

export function ExportExcelButton({ year, month, closedOn }: { year: number; month: number; closedOn: string | null }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  async function run(format: Format) {
    setBusy(true);
    setMessage('');
    try {
      const [finance, attendance, sessions, hours, discrepancy, clients, profiles, services, mod] = await Promise.all([
        dataService.getFinanceReport(year, month),
        dataService.getAttendanceSummary(year, month),
        dataService.listAdminSessions({ year, month }),
        dataService.getMonthlyTherapistHours(year, month),
        dataService.getMonthlyTherapistDiscrepancy(year, month),
        dataService.listClients(),
        dataService.listProfiles(),
        dataService.listServiceCatalog(),
        import('../utils/exportWorkbook'),
      ]);
      const input = {
        year,
        month,
        finance,
        attendance,
        sessions,
        hours,
        discrepancy,
        closedOn,
        lookups: {
          clients: new Map(clients.map((c) => [c.id, c.name])),
          therapists: new Map(profiles.map((p) => [p.id, p.display_name])),
          services: new Map(services.map((s) => [s.id, { code: s.code, name: s.name }])),
        },
      };
      const bytes = format === 'xlsx' ? mod.buildMonthlyWorkbook(input) : mod.buildMonthlyCsvZip(input);
      const blob = new Blob([bytes as BlobPart], {
        type: format === 'xlsx' ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' : 'application/zip',
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = format === 'xlsx' ? mod.workbookFileName(year, month) : mod.csvZipFileName(year, month);
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch (err) {
      setMessage(uiError(err, 'Export belum berhasil. Silakan coba lagi.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="export-box">
      <div className="actions">
        <button type="button" className="btn-secondary" onClick={() => void run('xlsx')} disabled={busy}>
          <FileSpreadsheet className="h-4 w-4" aria-hidden /> {busy ? 'Menyusun berkas…' : 'Export Excel (5 lembar)'}
        </button>
        <button type="button" className="btn-secondary" onClick={() => void run('csv')} disabled={busy}>
          <FileSpreadsheet className="h-4 w-4" aria-hidden /> CSV untuk Google Sheets
        </button>
      </div>
      {message && <p role="alert" className="recon-warn">{message}</p>}
    </div>
  );
}
