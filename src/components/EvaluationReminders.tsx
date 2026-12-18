import { useCallback } from 'react';
import { dataService } from '../services/dataService';
import { useResource } from './Clinic';
import { Badge, ServiceTag } from './Ui';
import { evaluationNextStep, evaluationReason } from '../utils/evaluation';

/** R14: clients that should get an Evaluasi now. Admin and finance read it; no money. */
export function EvaluationReminders() {
  const { data, feedback } = useResource(useCallback(() => dataService.getEvaluationDue(), []));
  return (
    <section aria-label="Pengingat Evaluasi" className="chart-card">
      <h2 className="section-title">
        Pengingat Evaluasi {data && data.length > 0 && <Badge tone="warning">{data.length}</Badge>}
      </h2>
      {feedback}
      {data && data.length === 0 && <p className="muted">Tidak ada klien yang perlu dievaluasi saat ini.</p>}
      {data?.map((r) => (
        <article key={`${r.client_id}-${r.reason}-${r.package_id ?? ''}`} className="clinic-item">
          <p className="card-title">
            {r.client_name} {r.service_code && <ServiceTag code={r.service_code} />}{' '}
            <Badge tone={r.reason === 'akhir_paket' ? 'info' : 'brand'}>{r.reason === 'akhir_paket' ? 'Akhir paket' : 'Berkala'}</Badge>
          </p>
          <p className="card-meta">{evaluationReason(r)}</p>
          <p className="card-meta">{evaluationNextStep(r)}</p>
        </article>
      ))}
    </section>
  );
}
