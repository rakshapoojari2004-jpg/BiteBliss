import { useCallback, useEffect, useState } from 'react';
import { History, SlidersHorizontal } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { adjustInventoryStock, fetchInventoryItems, fetchInventoryMovements } from '../../services/inventoryService';
import { Button, ErrorBanner, Modal, StatusBadge } from '../../components/common/UI';
import { DataTable } from '../../components/tables/DataTable';
import { FormField, Input, Select, Textarea } from '../../components/forms/FormControls';
import { formatDateTime, getErrorMessage } from '../../utils/formatters';

export function StaffInventoryPage() {
  const { hasPermission } = useAuth();
  const canAdjust = hasPermission('inventory.adjust');
  const toast = useToast();

  const [items, setItems] = useState([]);
  const [movements, setMovements] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState('all');

  const [adjustTarget, setAdjustTarget] = useState(null);
  const [adjustForm, setAdjustForm] = useState({ delta: '', movementType: 'restock', reason: '' });
  const [adjusting, setAdjusting] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setItems(await fetchInventoryItems());
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load inventory.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    document.title = 'Staff Inventory — Bite & Bliss';
    load();
  }, [load]);

  const handleAdjust = async (e) => {
    e.preventDefault();
    const delta = parseInt(adjustForm.delta, 10);
    if (Number.isNaN(delta) || delta === 0 || !adjustForm.reason.trim()) {
      toast.error('Enter a non-zero quantity change and a reason.');
      return;
    }
    setAdjusting(true);
    try {
      await adjustInventoryStock({
        inventoryItemId: adjustTarget.id,
        quantityDelta: delta,
        movementType: adjustForm.movementType,
        reason: adjustForm.reason.trim(),
      });
      toast.success('Stock updated.');
      setAdjustTarget(null);
      load();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setAdjusting(false);
    }
  };

  const openHistory = async (item) => {
    setHistoryOpen(true);
    try {
      setMovements(await fetchInventoryMovements(item?.id || null));
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const filtered = items.filter((i) => {
    const text = `${i.product?.name || ''} ${i.product?.sku || ''} ${i.variant?.variant_name || ''}`.toLowerCase();
    const matchesSearch = text.includes(search.trim().toLowerCase());
    const matchesFilter =
      filterMode === 'all' ||
      (filterMode === 'low' && i.available_quantity > 0 && i.available_quantity <= i.low_stock_threshold) ||
      (filterMode === 'out' && i.available_quantity <= 0);
    return matchesSearch && matchesFilter;
  });

  const columns = [
    {
      key: 'product',
      label: 'Product / Variant',
      render: (i) => (
        <div>
          <p className="font-medium text-ivory">{i.product?.name || '—'}</p>
          <p className="text-xs text-taupe">{i.variant?.variant_name || 'Base Product'}</p>
        </div>
      ),
    },
    { key: 'stock_quantity', label: 'On Hand', cellClass: 'tabular-nums' },
    { key: 'available_quantity', label: 'Available', cellClass: 'tabular-nums font-semibold text-gold-light' },
    {
      key: 'status',
      label: 'State',
      render: (i) => {
        if (!i.track_inventory) return <StatusBadge tone="neutral">Untracked</StatusBadge>;
        if (i.available_quantity <= 0) return <StatusBadge tone="danger">Out of Stock</StatusBadge>;
        if (i.available_quantity <= i.low_stock_threshold) return <StatusBadge tone="warning">Low Stock</StatusBadge>;
        return <StatusBadge tone="success">In Stock</StatusBadge>;
      },
    },
    {
      key: 'actions',
      label: 'Actions',
      render: (i) => (
        <div className="flex items-center gap-1.5">
          {canAdjust && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setAdjustTarget(i);
                setAdjustForm({ delta: '', movementType: 'restock', reason: '' });
              }}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" /> Adjust
            </Button>
          )}
          <Button variant="ghost" size="sm" onClick={() => openHistory(i)} title="History">
            <History className="w-4 h-4" />
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-3">
        <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search product or SKU..." className="max-w-xs" />
        <Select value={filterMode} onChange={(e) => setFilterMode(e.target.value)} className="w-44">
          <option value="all">All Stock</option>
          <option value="low">Low Stock</option>
          <option value="out">Out of Stock</option>
        </Select>
      </div>

      <ErrorBanner message={error} onRetry={load} />

      <DataTable
        columns={columns}
        rows={filtered}
        loading={loading}
        emptyTitle="No inventory records found"
        emptyDescription="Tracked product stock records will appear here."
      />

      <Modal open={Boolean(adjustTarget)} title={`Adjust Stock — ${adjustTarget?.product?.name || ''}`} onClose={() => setAdjustTarget(null)} maxWidth="max-w-md">
        <form onSubmit={handleAdjust} className="space-y-4">
          <FormField label="Movement Type" htmlFor="stf-inv-type">
            <Select id="stf-inv-type" value={adjustForm.movementType} onChange={(e) => setAdjustForm((f) => ({ ...f, movementType: e.target.value }))}>
              <option value="restock">Restock (+)</option>
              <option value="wastage">Wastage (-)</option>
              <option value="adjustment">Adjustment (+/-)</option>
            </Select>
          </FormField>
          <FormField label="Quantity Delta" htmlFor="stf-inv-delta" required>
            <Input id="stf-inv-delta" type="number" value={adjustForm.delta} onChange={(e) => setAdjustForm((f) => ({ ...f, delta: e.target.value }))} placeholder="e.g. 5 or -2" />
          </FormField>
          <FormField label="Reason" htmlFor="stf-inv-reason" required>
            <Textarea id="stf-inv-reason" rows={2} value={adjustForm.reason} onChange={(e) => setAdjustForm((f) => ({ ...f, reason: e.target.value }))} />
          </FormField>
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setAdjustTarget(null)}>Cancel</Button>
            <Button type="submit" loading={adjusting}>Save</Button>
          </div>
        </form>
      </Modal>

      <Modal open={historyOpen} title="Stock Movement History" onClose={() => setHistoryOpen(false)}>
        {movements.length === 0 ? (
          <p className="text-sm text-taupe">No movements recorded yet.</p>
        ) : (
          <ul className="divide-y divide-gold-border/50 text-xs">
            {movements.map((m) => (
              <li key={m.id} className="py-2.5 flex justify-between gap-3">
                <div>
                  <p className="text-ivory font-medium">
                    {m.movement_type} ({m.quantity_delta > 0 ? `+${m.quantity_delta}` : m.quantity_delta})
                  </p>
                  <p className="text-cream">{m.reason}</p>
                </div>
                <span className="text-taupe">{formatDateTime(m.created_at)}</span>
              </li>
            ))}
          </ul>
        )}
      </Modal>
    </div>
  );
}
