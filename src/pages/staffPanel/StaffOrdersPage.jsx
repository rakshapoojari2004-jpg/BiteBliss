import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Eye } from 'lucide-react';
import { fetchStaffOrders } from '../../services/staffService';
import { Button, ErrorBanner, StatusBadge } from '../../components/common/UI';
import { Input, Select } from '../../components/forms/FormControls';
import { DataTable } from '../../components/tables/DataTable';
import { formatCurrency, formatDate, getErrorMessage } from '../../utils/formatters';
import { ORDER_STATUS_META } from '../../utils/orderTransitions';

export function StaffOrdersPage() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [fulfilment, setFulfilment] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setOrders(await fetchStaffOrders({ status, search, fulfilment }));
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load orders.'));
    } finally {
      setLoading(false);
    }
  }, [status, search, fulfilment]);

  useEffect(() => {
    document.title = 'Order Processing — Bite & Bliss Staff';
    load();
  }, [load]);

  const columns = [
    {
      key: 'order_number',
      label: 'Order #',
      render: (o) => (
        <Link to={`/staff/orders/${o.id}`} className="font-medium text-gold-light hover:underline">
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
          <p className="text-xs text-taupe">{o.customer_phone_snapshot || '—'}</p>
        </div>
      ),
    },
    {
      key: 'scheduled_date',
      label: 'Schedule',
      render: (o) => (
        <div className="text-xs">
          <p className="capitalize text-ivory">{o.fulfilment_type}</p>
          <p className="text-taupe">
            {o.scheduled_date ? formatDate(o.scheduled_date) : 'Unscheduled'}{' '}
            {o.delivery_slot?.slot_label ? `• ${o.delivery_slot.slot_label}` : ''}
          </p>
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
      key: 'payment_status',
      label: 'Payment',
      render: (o) => (
        <span className="text-xs text-cream capitalize">
          {o.payment_method || 'cod'} ({String(o.payment_status || 'pending').replace(/_/g, ' ')})
        </span>
      ),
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
        <Link to={`/staff/orders/${o.id}`}>
          <Button variant="ghost" size="sm">
            <Eye className="w-4 h-4" /> Open
          </Button>
        </Link>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-3">
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search order # or customer..."
          className="max-w-xs"
        />
        <Select value={status} onChange={(e) => setStatus(e.target.value)} className="w-48">
          <option value="">All Statuses</option>
          {Object.entries(ORDER_STATUS_META).map(([k, m]) => (
            <option key={k} value={k}>
              {m.label}
            </option>
          ))}
        </Select>
        <Select value={fulfilment} onChange={(e) => setFulfilment(e.target.value)} className="w-44">
          <option value="">All Fulfilment</option>
          <option value="delivery">Delivery</option>
          <option value="pickup">Pickup</option>
        </Select>
      </div>

      <ErrorBanner message={error} onRetry={load} />

      <DataTable
        columns={columns}
        rows={orders}
        loading={loading}
        emptyTitle="No orders found"
        emptyDescription="Customer orders ready for verification and fulfilment will appear here."
      />
    </div>
  );
}
