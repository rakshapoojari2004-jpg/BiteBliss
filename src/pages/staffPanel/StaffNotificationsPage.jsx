import { useCallback, useEffect, useState } from 'react';
import { Check } from 'lucide-react';
import { fetchStaffNotifications, markStaffNotificationRead } from '../../services/staffService';
import { Button, EmptyState, ErrorBanner, LoadingState, StatusBadge } from '../../components/common/UI';
import { formatDateTime, getErrorMessage } from '../../utils/formatters';

export function StaffNotificationsPage() {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setRows(await fetchStaffNotifications());
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load notifications.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    document.title = 'Staff Notifications — Bite & Bliss';
    load();
  }, [load]);

  const handleRead = async (id) => {
    try {
      await markStaffNotificationRead(id);
      setRows((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: true } : n)));
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  if (loading) return <LoadingState />;

  return (
    <div className="space-y-4">
      <ErrorBanner message={error} onRetry={load} />
      {rows.length === 0 ? (
        <EmptyState title="No notifications" description="Order assignments, prep alerts, and updates will appear here." />
      ) : (
        <ul className="space-y-3">
          {rows.map((n) => (
            <li
              key={n.id}
              className={`rounded-xl border p-4 flex flex-wrap items-start justify-between gap-4 ${
                n.is_read ? 'bg-charcoal border-gold-border/50' : 'bg-raised border-gold/60'
              }`}
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <h2 className="font-medium text-ivory">{n.title}</h2>
                  {!n.is_read && <StatusBadge tone="gold">Unread</StatusBadge>}
                </div>
                <p className="text-sm text-cream">{n.message}</p>
                <p className="text-xs text-taupe">{formatDateTime(n.created_at)}</p>
              </div>
              {!n.is_read && (
                <Button variant="secondary" size="sm" onClick={() => handleRead(n.id)}>
                  <Check className="w-3.5 h-3.5" /> Mark Read
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
