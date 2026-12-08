import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Eye } from 'lucide-react';
import { fetchOrders } from '../../services/commerceService';
import { Button, ErrorBanner, StatusBadge } from '../../components/common/UI';
import { Input, Select } from '../../components/forms/FormControls';
import { DataTable } from '../../components/tables/DataTable';
import { formatCurrency, formatDate, getErrorMessage } from '../../utils/formatters';
import { ORDER_STATUS_META } from '../../utils/orderTransitions';

export function OrdersPage() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setOrders(await fetchOrders({ status, search, fromDate, toDate }));
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load orders.'));
    } finally {
      setLoading(false);
    }
  }, [status, search, fromDate, toDate]);

  useEffect(() => {
    load();
  }, [load]);

  const columns = [
    {
      key: 'order_number',
      label: 'Order #',
      render: (o) => (
        <Link to={`/admin/orders/${o.id}`} className="font-medium text-gold-light hover:underline">
          {o.order_number}
        </Link>
      ),
    },
    {
      key: 'customer',
      label: 'Customer',
      render: (o) => (
        <div>
          <p className="text-ivory">{o.customer_name_snapshot}</p>
          <p className="text-xs text-taupe">{o.customer_phone_snapshot || o.customer_email_snapshot || '—'}</p>
        </div>
      ),
    },
    {
      key: 'fulfilment',
      label: 'Fulfilment',
      render: (o) => (
        <div className="text-xs">
          <p className="capitalize text-ivory">{o.fulfilment_type}</p>
          <p className="text-taupe">{o.scheduled_date ? formatDate(o.scheduled_date) : 'Unscheduled'}</p>
        </div>
      ),
    },
    {
      key: 'payment_status',
      label: 'Payment',
      render: (o) => (
        <div className="text-xs">
          <p className="uppercase text-cream">{o.payment_method || 'cod'}</p>
          <p className="text-taupe capitalize">{String(o.payment_status || 'pending').replace(/_/g, ' ')}</p>
        </div>
      ),
    },
    {
      key: 'order_status',
      label: 'Status',
      render: (o) => {
        const meta = ORDER_STATUS_META[o.order_status] || { label: o.order_status, tone: 'neutral' };
        return <StatusBadge tone={meta.tone}>{meta.label}</StatusBadge>;
      },
    },
    {
      key: 'total_amount',
      label: 'Total',
      cellClass: 'tabular-nums font-medium',
      render: (o) => formatCurrency(o.total_amount),
    },
    {
      key: 'actions',
      label: '',
      render: (o) => (
        <Link to={`/admin/orders/${o.id}`}>
          <Button variant="ghost" size="sm">
            <Eye className="w-4 h-4" /> View
          </Button>
        </Link>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search order #, customer name, phone..."
          className="max-w-xs"
        />
        <Select value={status} onChange={(e) => setStatus(e.target.value)} className="w-48">
          <option value="">All Order Statuses</option>
          {Object.entries(ORDER_STATUS_META).map(([key, meta]) => (
            <option key={key} value={key}>
              {meta.label}
            </option>
          ))}
        </Select>
        <Input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="w-40" aria-label="From date" />
        <Input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="w-40" aria-label="To date" />
      </div>

      <ErrorBanner message={error} onRetry={load} />

      <DataTable
        columns={columns}
        rows={orders}
        loading={loading}
        emptyTitle="No orders found"
        emptyDescription="Real customer orders will appear here once placed through the storefront or recorded in the database."
      />
    </div>
  );
}
