import { useCallback, useEffect, useState } from 'react';
import { fetchStaffOperationalReport } from '../../services/staffService';
import { Button, Card, EmptyState, ErrorBanner, LoadingState } from '../../components/common/UI';
import { FormField, Input } from '../../components/forms/FormControls';
import { getErrorMessage } from '../../utils/formatters';
import { ORDER_STATUS_META } from '../../utils/orderTransitions';

export function StaffReportsPage() {
  const [fromDate, setFromDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 30);
    return d.toISOString().slice(0, 10);
  });
  const [toDate, setToDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setReport(await fetchStaffOperationalReport({ fromDate, toDate }));
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load operational report.'));
    } finally {
      setLoading(false);
    }
  }, [fromDate, toDate]);

  useEffect(() => {
    document.title = 'Operational Reports — Bite & Bliss Staff';
    load();
  }, [load]);

  return (
    <div className="space-y-6">
      <div className="rounded-xl bg-charcoal border border-gold-border/70 p-4 flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-wrap items-end gap-3">
          <FormField label="From Date" htmlFor="rep-from">
            <Input id="rep-from" type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="w-44" />
          </FormField>
          <FormField label="To Date" htmlFor="rep-to">
            <Input id="rep-to" type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="w-44" />
          </FormField>
        </div>
        <Button variant="secondary" size="sm" onClick={load} loading={loading}>
          Refresh Report
        </Button>
      </div>

      <ErrorBanner message={error} onRetry={load} />

      {loading && !report ? (
        <LoadingState />
      ) : !report ? (
        <EmptyState title="Report unavailable" description="Operational summary data will appear here once orders are recorded." />
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-xl bg-charcoal border border-gold-border/80 p-5">
              <p className="text-xs uppercase tracking-wider text-taupe">Orders in Period</p>
              <p className="font-serif text-3xl text-ivory mt-1 tabular-nums">{report.total_orders ?? 0}</p>
            </div>
            <div className="rounded-xl bg-charcoal border border-gold-border/80 p-5">
              <p className="text-xs uppercase tracking-wider text-taupe">Delivery vs Pickup</p>
              <p className="text-sm text-ivory mt-2 tabular-nums">
                Delivery: {report.fulfilment_counts?.delivery ?? 0} • Pickup: {report.fulfilment_counts?.pickup ?? 0}
              </p>
            </div>
            <div className="rounded-xl bg-charcoal border border-gold-border/80 p-5">
              <p className="text-xs uppercase tracking-wider text-taupe">COD Collections</p>
              <p className="font-serif text-3xl text-gold-light mt-1 tabular-nums">{report.cod_collected_count ?? 0}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card title="Orders by Status">
              {Object.keys(report.status_counts || {}).length === 0 ? (
                <p className="text-xs text-taupe">No orders in selected date range.</p>
              ) : (
                <ul className="divide-y divide-gold-border/50 text-sm">
                  {Object.entries(report.status_counts).map(([statusKey, count]) => (
                    <li key={statusKey} className="py-2.5 flex justify-between">
                      <span className="text-cream">{ORDER_STATUS_META[statusKey]?.label || statusKey}</span>
                      <span className="font-semibold text-ivory tabular-nums">{count}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card title="Operational Tasks Summary">
              {Object.keys(report.task_counts || {}).length === 0 ? (
                <p className="text-xs text-taupe">No tasks recorded in selected date range.</p>
              ) : (
                <ul className="divide-y divide-gold-border/50 text-sm">
                  {Object.entries(report.task_counts).map(([statusKey, count]) => (
                    <li key={statusKey} className="py-2.5 flex justify-between capitalize">
                      <span className="text-cream">{statusKey.replace(/_/g, ' ')}</span>
                      <span className="font-semibold text-ivory tabular-nums">{count}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
