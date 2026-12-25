import { DashboardCharts } from '../components/DashboardCharts';
import { EvaluationReminders } from '../components/EvaluationReminders';
import { TherapistReports } from '../components/TherapistReports';
import { FinanceReportPage } from './FinancePages';

/** Dashboard for admin and finance: the finance report plus the Gelombang 2 sections. */
export function DashboardPage() {
  return (
    <FinanceReportPage
      title="Dashboard"
      showReconciliation={false}
      renderExtra={(period) => (
        <>
          <EvaluationReminders />
          <DashboardCharts {...period} />
          <TherapistReports {...period} />
        </>
      )}
    />
  );
}
