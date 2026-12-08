import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CakeSlice, FolderTree, ShoppingBag, Users, AlertTriangle, IndianRupee, Clock } from 'lucide-react';
import { fetchDashboardMetrics } from '../../services/dashboardService';
import { Button, Card, EmptyState, ErrorBanner, LoadingState, StatusBadge } from '../../components/common/UI';
import { FormField, Input } from '../../components/forms/FormControls';
import { formatCurrency, formatDate, getErrorMessage } from '../../utils/formatters';
import { ORDER_STATUS_META } from '../../utils/orderTransitions';

export function DashboardPage() {
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [metrics, setMetrics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await fetchDashboardMetrics({ fromDate, toDate });
      setMetrics(data);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load dashboard metrics.'));
    } finally {
      setLoading(false);
    }
  }, [fromDate, toDate]);

  useEffect(() => {
    load();
  }, [load]);

  if (loading && !metrics) return <LoadingState message="Loading Bite & Bliss analytics..." />;

  return (
    <div className="space-y-6">
      {/* Date Filter Bar */}
      <div className="flex flex-wrap items-end justify-between gap-4 rounded-xl bg-charcoal border border-gold-border/70 p-4">
        <div className="flex flex-wrap items-end gap-3">
          <FormField label="From Date" htmlFor="dash-from">
            <Input id="dash-from" type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="w-44" />
          </FormField>
          <FormField label="To Date" htmlFor="dash-to">
            <Input id="dash-to" type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="w-44" />
          </FormField>
          {(fromDate || toDate) && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setFromDate('');
                setToDate('');
              }}
            >
              Clear Filter
            </Button>
          )}
        </div>
        <Button variant="secondary" size="sm" onClick={load} loading={loading}>
          Refresh Data
        </Button>
      </div>

      <ErrorBanner message={error} onRetry={load} />

      {metrics && (
        <>
          {/* Stat Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <StatCard
              icon={CakeSlice}
              label="Products (Active / Total)"
              value={`${metrics.activeProducts} / ${metrics.totalProducts}`}
              sub={`${metrics.totalCategories} categories`}
            />
            <StatCard
              icon={ShoppingBag}
              label="Orders (Pending / Total)"
              value={`${metrics.pendingOrders} / ${metrics.totalOrders}`}
              sub={`${metrics.completedOrders} completed`}
            />
            <StatCard
              icon={Users}
              label="Registered Customers"
              value={String(metrics.totalCustomers)}
              sub="From customers table"
            />
            <StatCard
              icon={IndianRupee}
              label="Verified / Collected Sales"
              value={metrics.hasReliableSalesData ? formatCurrency(metrics.verifiedSalesTotal) : 'No sales recorded'}
              sub={
                metrics.hasReliableSalesData
                  ? 'Paid or completed orders in range'
                  : 'Appears once orders are paid/completed'
              }
            />
          </div>

          {/* Alerts Row */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card
              title="Low & Out-of-Stock Products"
              subtitle="Live inventory items with stock tracking enabled"
              action={
                <Link to="/admin/inventory" className="text-xs text-gold hover:text-gold-light">
                  Manage Inventory →
                </Link>
              }
            >
              {metrics.outOfStockItems.length === 0 && metrics.lowStockItems.length === 0 ? (
                <EmptyState
                  title="No stock alerts"
                  description="All tracked products are above their low-stock thresholds, or no inventory items have been added yet."
                />
              ) : (
                <ul className="divide-y divide-gold-border/50">
                  {metrics.outOfStockItems.map((item) => (
                    <li key={item.id} className="py-3 flex items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-medium text-ivory">
                          {item.products?.name}
                          {item.product_variants?.variant_name ? ` — ${item.product_variants.variant_name}` : ''}
                        </p>
                        <p className="text-xs text-taupe">Threshold: {item.low_stock_threshold}</p>
                      </div>
                      <StatusBadge tone="danger">Out of Stock (0)</StatusBadge>
                    </li>
                  ))}
                  {metrics.lowStockItems.map((item) => (
                    <li key={item.id} className="py-3 flex items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-medium text-ivory">
                          {item.products?.name}
                          {item.product_variants?.variant_name ? ` — ${item.product_variants.variant_name}` : ''}
                        </p>
                        <p className="text-xs text-taupe">Threshold: {item.low_stock_threshold}</p>
                      </div>
                      <StatusBadge tone="warning">
                        <AlertTriangle className="w-3 h-3 mr-1" /> {item.available_quantity} left
                      </StatusBadge>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card
              title="Upcoming Scheduled Orders"
              subtitle="Active orders with a scheduled delivery or pickup date"
              action={
                <Link to="/admin/orders" className="text-xs text-gold hover:text-gold-light">
                  View All Orders →
                </Link>
              }
            >
              {metrics.upcomingScheduledOrders.length === 0 ? (
                <EmptyState
                  title="No upcoming scheduled orders"
                  description="Scheduled delivery and pickup orders will appear here automatically."
                />
              ) : (
                <ul className="divide-y divide-gold-border/50">
                  {metrics.upcomingScheduledOrders.map((order) => (
                    <li key={order.id} className="py-3 flex items-center justify-between gap-3">
                      <div>
                        <Link to={`/admin/orders/${order.id}`} className="text-sm font-medium text-gold-light hover:underline">
                          {order.order_number}
                        </Link>
                        <p className="text-xs text-cream">
                          {order.customer_name_snapshot} • {order.fulfilment_type}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-xs text-ivory flex items-center gap-1 justify-end">
                          <Clock className="w-3 h-3 text-gold" /> {formatDate(order.scheduled_date)}
                        </p>
                        <p className="text-xs text-taupe tabular-nums">{formatCurrency(order.total_amount)}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>

          {/* Recent Orders */}
          <Card
            title="Recent Orders"
            subtitle="Latest database order records"
            action={
              <Link to="/admin/orders" className="text-xs text-gold hover:text-gold-light">
                Open Order Management →
              </Link>
            }
          >
            {metrics.recentOrders.length === 0 ? (
              <EmptyState
                title="No orders yet"
                description="No orders have been recorded in the database. Statistics remain zero until real orders exist."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-gold-border/70 text-xs uppercase tracking-wider text-gold-light">
                      <th className="py-2.5 pr-4">Order #</th>
                      <th className="py-2.5 pr-4">Customer</th>
                      <th className="py-2.5 pr-4">Fulfilment</th>
                      <th className="py-2.5 pr-4">Status</th>
                      <th className="py-2.5 pr-4">Total</th>
                      <th className="py-2.5">Created</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gold-border/40 text-sm">
                    {metrics.recentOrders.map((o) => {
                      const meta = ORDER_STATUS_META[o.order_status] || { label: o.order_status, tone: 'neutral' };
                      return (
                        <tr key={o.id}>
                          <td className="py-3 pr-4">
                            <Link to={`/admin/orders/${o.id}`} className="text-gold-light hover:underline font-medium">
                              {o.order_number}
                            </Link>
                          </td>
                          <td className="py-3 pr-4">{o.customer_name_snapshot}</td>
                          <td className="py-3 pr-4 capitalize text-cream">{o.fulfilment_type}</td>
                          <td className="py-3 pr-4">
                            <StatusBadge tone={meta.tone}>{meta.label}</StatusBadge>
                          </td>
                          <td className="py-3 pr-4 tabular-nums">{formatCurrency(o.total_amount)}</td>
                          <td className="py-3 text-taupe">{formatDate(o.created_at)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </>
      )}
    </div>
  );
}

function StatCard({ icon: Icon, label, value, sub }) {
  return (
    <div className="rounded-xl bg-charcoal border border-gold-border/80 p-5 shadow-panel">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs uppercase tracking-wider text-taupe">{label}</span>
        <Icon className="w-4 h-4 text-gold" aria-hidden="true" />
      </div>
      <p className="font-serif text-3xl font-semibold text-ivory mt-2 tabular-nums">{value}</p>
      <p className="text-xs text-cream mt-1">{sub}</p>
    </div>
  );
}
