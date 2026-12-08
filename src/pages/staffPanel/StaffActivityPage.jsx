import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { fetchMyStaffActivity } from '../../services/staffService';
import { Card, EmptyState, ErrorBanner, LoadingState } from '../../components/common/UI';
import { formatDateTime, getErrorMessage } from '../../utils/formatters';

export function StaffActivityPage() {
  const { profile } = useAuth();
  const [data, setData] = useState({ auditLogs: [], inventoryMovements: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!profile?.id) return;
    setLoading(true);
    setError('');
    try {
      setData(await fetchMyStaffActivity(profile.id));
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load activity history.'));
    } finally {
      setLoading(false);
    }
  }, [profile?.id]);

  useEffect(() => {
    document.title = 'My Activity — Bite & Bliss Staff';
    load();
  }, [load]);

  if (loading) return <LoadingState />;

  return (
    <div className="space-y-6">
      <ErrorBanner message={error} onRetry={load} />

      <Card title="My Operational Actions" subtitle="Scoped strictly to actions recorded by your account">
        {data.auditLogs.length === 0 ? (
          <EmptyState title="No operational actions recorded yet" description="Order transitions, COD confirmations, and task completions you perform will appear here." />
        ) : (
          <ul className="divide-y divide-gold-border/50 text-sm">
            {data.auditLogs.map((log) => (
              <li key={log.id} className="py-3 flex flex-wrap justify-between gap-3">
                <div>
                  <p className="font-medium text-gold-light">{log.action}</p>
                  <p className="text-xs text-cream">
                    {log.entity_type} {log.entity_id ? `• ${log.entity_id}` : ''}
                  </p>
                </div>
                <span className="text-xs text-taupe">{formatDateTime(log.created_at)}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {data.inventoryMovements.length > 0 && (
        <Card title="My Stock Adjustments">
          <ul className="divide-y divide-gold-border/50 text-sm">
            {data.inventoryMovements.map((m) => (
              <li key={m.id} className="py-3 flex justify-between gap-3">
                <div>
                  <p className="text-ivory font-medium">
                    {m.product?.name} ({m.quantity_delta > 0 ? `+${m.quantity_delta}` : m.quantity_delta})
                  </p>
                  <p className="text-xs text-cream">{m.reason}</p>
                </div>
                <span className="text-xs text-taupe">{formatDateTime(m.created_at)}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
