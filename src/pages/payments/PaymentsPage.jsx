import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { RefreshCw, RotateCcw, ShieldCheck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import {
  fetchAdminPaymentLedger,
  fetchWebhookEvents,
  initiateAdminRefund,
  reconcileAdminPayment,
} from '../../services/paymentService';
import { Button, Card, ErrorBanner, Modal, StatusBadge } from '../../components/common/UI';
import { DataTable } from '../../components/tables/DataTable';
import { FormField, Input, Select, Textarea } from '../../components/forms/FormControls';
import { formatCurrency, formatDateTime, getErrorMessage } from '../../utils/formatters';
import { PAYMENT_STATUS_META } from '../../utils/orderTransitions';

export function PaymentsPage() {
  const { hasPermission } = useAuth();
  const canManage = hasPermission('orders.manage');
  const toast = useToast();

  const [tab, setTab] = useState('payments');
  const [rows, setRows] = useState([]);
  const [webhooks, setWebhooks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [missingMigration, setMissingMigration] = useState(false);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [methodFilter, setMethodFilter] = useState('');
  const [refundFilter, setRefundFilter] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const [reconcilingId, setReconcilingId] = useState('');
  const [refundTarget, setRefundTarget] = useState(null);
  const [refundAmount, setRefundAmount] = useState('');
  const [refundReason, setRefundReason] = useState('');
  const [refunding, setRefunding] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [payResult, hookData] = await Promise.all([
        fetchAdminPaymentLedger({
          status: statusFilter,
          method: methodFilter,
          refundStatus: refundFilter,
          search,
          fromDate,
          toDate,
        }),
        fetchWebhookEvents(60),
      ]);
      setRows(payResult.rows || []);
      setMissingMigration(Boolean(payResult.missingPaymentsMigration));
      setWebhooks(hookData);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load payment records.'));
    } finally {
      setLoading(false);
    }
  }, [statusFilter, methodFilter, refundFilter, search, fromDate, toDate]);

  useEffect(() => {
    load();
  }, [load]);

  const handleReconcile = async (payment) => {
    setReconcilingId(payment.id);
    try {
      const res = await reconcileAdminPayment(payment.id);
      toast.success(
        res.status === 'paid'
          ? `Payment reconciled & verified for ${res.order_number || 'order'}.`
          : `Reconciliation complete (status: ${res.status}).`
      );
      load();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to reconcile payment.'));
    } finally {
      setReconcilingId('');
    }
  };

  const openRefundModal = (payment) => {
    const remaining = Math.max(Number(payment.amount || 0) - Number(payment.refunded_amount || 0), 0);
    setRefundTarget(payment);
    setRefundAmount(remaining.toFixed(2));
    setRefundReason('');
  };

  const handleRefundSubmit = async (e) => {
    e.preventDefault();
    const amt = Number(refundAmount || 0);
    if (!refundTarget || amt <= 0) {
      toast.error('Enter a valid positive refund amount.');
      return;
    }
    setRefunding(true);
    try {
      await initiateAdminRefund({
        paymentId: refundTarget.id,
        amount: amt,
        reason: refundReason.trim() || 'Admin initiated refund',
      });
      toast.success('Refund initiated via Razorpay and recorded.');
      setRefundTarget(null);
      load();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to initiate refund.'));
    } finally {
      setRefunding(false);
    }
  };

  const paymentColumns = [
    {
      key: 'created_at',
      label: 'Date',
      render: (p) => <span className="text-xs text-cream whitespace-nowrap">{formatDateTime(p.created_at)}</span>,
    },
    {
      key: 'order',
      label: 'Order & Customer',
      render: (p) => (
        <div>
          {p.order ? (
            <Link to={`/admin/orders/${p.order.id}`} className="font-medium text-gold-light hover:underline">
              {p.order.order_number}
            </Link>
          ) : (
            <span className="text-taupe">—</span>
          )}
          <p className="text-xs text-cream">{p.order?.customer_name_snapshot || '—'}</p>
        </div>
      ),
    },
    {
      key: 'provider',
      label: 'Method & IDs',
      render: (p) => (
        <div className="text-xs space-y-0.5">
          <p className="uppercase text-ivory font-medium">{p.method || p.provider}</p>
          {p.razorpay_order_id && <p className="text-taupe font-mono">Ord: {p.razorpay_order_id}</p>}
          {p.razorpay_payment_id && <p className="text-gold-light font-mono">Pay: {p.razorpay_payment_id}</p>}
        </div>
      ),
    },
    {
      key: 'amount',
      label: 'Amount',
      cellClass: 'tabular-nums',
      render: (p) => (
        <div>
          <p className="font-semibold text-gold-light">{formatCurrency(p.amount)}</p>
          {Number(p.refunded_amount || 0) > 0 && (
            <p className="text-[11px] text-warning">Refunded: {formatCurrency(p.refunded_amount)}</p>
          )}
        </div>
      ),
    },
    {
      key: 'status',
      label: 'Status & Verification',
      render: (p) => {
        const meta = PAYMENT_STATUS_META[p.status] || { label: p.status, tone: 'neutral' };
        return (
          <div className="space-y-1">
            <StatusBadge tone={meta.tone}>{meta.label}</StatusBadge>
            <p className="text-[11px] text-taupe capitalize">
              Verify: {String(p.verification_status || 'unverified').replace(/_/g, ' ')}
              {p.failure_reason ? ` • ${p.failure_reason}` : ''}
            </p>
          </div>
        );
      },
    },
    {
      key: 'actions',
      label: 'Actions',
      render: (p) => {
        const remaining = Math.max(Number(p.amount || 0) - Number(p.refunded_amount || 0), 0);
        return (
          <div className="flex flex-wrap items-center gap-1.5">
            {canManage && p.provider === 'razorpay' && p.razorpay_order_id && (
              <Button
                variant="secondary"
                size="sm"
                loading={reconcilingId === p.id}
                onClick={() => handleReconcile(p)}
                title="Reconcile status with Razorpay API"
              >
                <RefreshCw className="w-3.5 h-3.5" /> Reconcile
              </Button>
            )}
            {canManage && p.provider === 'razorpay' && p.razorpay_payment_id && p.status === 'paid' && remaining > 0 && (
              <Button variant="ghost" size="sm" className="text-danger" onClick={() => openRefundModal(p)}>
                <RotateCcw className="w-3.5 h-3.5" /> Refund
              </Button>
            )}
          </div>
        );
      },
    },
  ];

  const webhookColumns = [
    {
      key: 'created_at',
      label: 'Timestamp',
      render: (w) => <span className="text-xs text-cream whitespace-nowrap">{formatDateTime(w.created_at)}</span>,
    },
    {
      key: 'event_type',
      label: 'Event Type',
      render: (w) => (
        <div>
          <p className="font-medium text-ivory">{w.event_type}</p>
          <p className="text-[11px] text-taupe font-mono">{w.event_id}</p>
        </div>
      ),
    },
    {
      key: 'refs',
      label: 'Gateway References',
      render: (w) => (
        <div className="text-xs font-mono text-cream">
          {w.razorpay_order_id && <p>Ord: {w.razorpay_order_id}</p>}
          {w.razorpay_payment_id && <p>Pay: {w.razorpay_payment_id}</p>}
        </div>
      ),
    },
    {
      key: 'signature_verified',
      label: 'Signature',
      render: (w) => (
        <StatusBadge tone={w.signature_verified ? 'success' : 'danger'}>
          {w.signature_verified ? 'Verified' : 'Rejected'}
        </StatusBadge>
      ),
    },
    {
      key: 'processing_status',
      label: 'Outcome',
      render: (w) => (
        <div>
          <StatusBadge tone={w.processing_status === 'processed' ? 'success' : w.processing_status === 'failed' ? 'danger' : 'neutral'}>
            {w.processing_status}
          </StatusBadge>
          {w.error_message && <p className="text-[11px] text-danger mt-0.5">{w.error_message}</p>}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Button variant={tab === 'payments' ? 'primary' : 'secondary'} size="sm" onClick={() => setTab('payments')}>
            Payments &amp; Refunds ({rows.length})
          </Button>
          <Button variant={tab === 'webhooks' ? 'primary' : 'secondary'} size="sm" onClick={() => setTab('webhooks')}>
            <ShieldCheck className="w-4 h-4" /> Webhook Events ({webhooks.length})
          </Button>
        </div>
        <Button variant="ghost" size="sm" onClick={load}>
          <RefreshCw className="w-4 h-4" /> Refresh
        </Button>
      </div>

      {tab === 'payments' && (
        <Card>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Order #, Razorpay ID, Customer..."
            />
            <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="">All Payment Statuses</option>
              {Object.entries(PAYMENT_STATUS_META).map(([k, m]) => (
                <option key={k} value={k}>
                  {m.label}
                </option>
              ))}
            </Select>
            <Select value={methodFilter} onChange={(e) => setMethodFilter(e.target.value)}>
              <option value="">All Providers</option>
              <option value="razorpay">Razorpay</option>
              <option value="cod">Cash on Delivery</option>
              <option value="manual_offline">Manual Offline</option>
            </Select>
            <Select value={refundFilter} onChange={(e) => setRefundFilter(e.target.value)}>
              <option value="">All Refund States</option>
              <option value="none">No Refund</option>
              <option value="partial">Partial Refund</option>
              <option value="full">Full Refund</option>
            </Select>
            <div className="grid grid-cols-2 gap-2">
              <Input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} aria-label="From date" />
              <Input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} aria-label="To date" />
            </div>
          </div>
        </Card>
      )}

      <ErrorBanner message={error} onRetry={load} />

      {missingMigration && (
        <div
          role="status"
          className="rounded-xl bg-charcoal border border-warning/40 p-4 text-xs sm:text-sm text-cream space-y-1.5"
        >
          <p className="font-semibold text-warning">
            Phase 4 Payment Ledger Setup Pending (Showing Order Payment Summary)
          </p>
          <p className="text-cream/90 leading-relaxed">
            Currently displaying order payment statuses from your live <code className="text-ivory">orders</code>{' '}
            table. To enable full Razorpay payment logs, webhook verification, reconciliation, and refunds, run{' '}
            <code className="text-gold-light">database_phase2_migration.sql</code>,{' '}
            <code className="text-gold-light">database_phase3_migration.sql</code>, and{' '}
            <code className="text-gold-light">database_phase4_migration.sql</code> in{' '}
            <strong>Supabase Dashboard &rarr; SQL Editor</strong> in that order, then click Refresh.
          </p>
        </div>
      )}

      {tab === 'payments' ? (
        <DataTable
          columns={paymentColumns}
          rows={rows}
          loading={loading}
          emptyTitle="No payment transactions yet"
          emptyDescription="Verified Razorpay payments and COD records will appear here automatically."
        />
      ) : (
        <DataTable
          columns={webhookColumns}
          rows={webhooks}
          loading={loading}
          emptyTitle="No webhook events received yet"
          emptyDescription="Signed Razorpay webhook deliveries will be logged here idempotently."
        />
      )}

      <Modal
        open={Boolean(refundTarget)}
        title={`Initiate Refund — ${refundTarget?.order?.order_number || ''}`}
        onClose={() => setRefundTarget(null)}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleRefundSubmit} className="space-y-4">
          <p className="text-xs text-cream">
            Captured: <strong className="text-ivory">{formatCurrency(refundTarget?.amount)}</strong> • Already Refunded:{' '}
            <strong className="text-warning">{formatCurrency(refundTarget?.refunded_amount || 0)}</strong>
          </p>
          <FormField label="Refund Amount (INR)" htmlFor="ref-amt" required>
            <Input
              id="ref-amt"
              type="number"
              step="0.01"
              min="1"
              value={refundAmount}
              onChange={(e) => setRefundAmount(e.target.value)}
            />
          </FormField>
          <FormField label="Refund Reason" htmlFor="ref-reason" required>
            <Textarea
              id="ref-reason"
              rows={2}
              value={refundReason}
              onChange={(e) => setRefundReason(e.target.value)}
              placeholder="Customer requested cancellation / Damaged item"
            />
          </FormField>
          <div className="flex justify-end gap-3 pt-2">
            <Button variant="secondary" onClick={() => setRefundTarget(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="danger" loading={refunding}>
              Issue Razorpay Refund
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
