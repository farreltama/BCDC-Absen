import { DashboardCharts } from '../components/DashboardCharts';
import { FinanceReportPage } from './FinancePages';

/** Dashboard for admin and finance: the finance report plus the Gelombang 2 sections. */
export function DashboardPage() {
  return (
    <FinanceReportPage
      title="Dashboard"
      renderExtra={(period) => (
        <>
          <DashboardCharts {...period} />
        </>
      )}
    />
  );
}
