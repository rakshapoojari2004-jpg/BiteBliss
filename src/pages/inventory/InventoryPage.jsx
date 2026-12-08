import { useCallback, useEffect, useState } from 'react';
import { History, Plus, Settings2, SlidersHorizontal } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { fetchProducts } from '../../services/catalogService';
import {
  adjustInventoryStock,
  createInventoryItem,
  fetchInventoryItems,
  fetchInventoryMovements,
  updateInventoryConfig,
} from '../../services/inventoryService';
import { Button, ErrorBanner, Modal, StatusBadge } from '../../components/common/UI';
import { DataTable } from '../../components/tables/DataTable';
import { FormField, Input, Select, Textarea, Toggle } from '../../components/forms/FormControls';
import { formatDateTime, getErrorMessage } from '../../utils/formatters';
import { getInventoryStockStatus } from '../../utils/pricing';

export function InventoryPage() {
  const { hasPermission } = useAuth();
  const canAdjust = hasPermission('inventory.adjust');
  const toast = useToast();

  const [items, setItems] = useState([]);
  const [products, setProducts] = useState([]);
  const [movements, setMovements] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState('all');

  const [adjustTarget, setAdjustTarget] = useState(null);
  const [adjustForm, setAdjustForm] = useState({ delta: '', movementType: 'restock', reason: '' });
  const [adjusting, setAdjusting] = useState(false);

  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState({
    product_id: '',
    stock_quantity: '0',
    low_stock_threshold: '5',
    track_inventory: true,
    allow_backorder: false,
  });
  const [creating, setCreating] = useState(false);

  const [configTarget, setConfigTarget] = useState(null);
  const [configForm, setConfigForm] = useState({
    track_inventory: true,
    allow_backorder: false,
    low_stock_threshold: '5',
  });
  const [savingConfig, setSavingConfig] = useState(false);

  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyTitle, setHistoryTitle] = useState('Recent Stock Movements');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [inv, prods] = await Promise.all([fetchInventoryItems(), fetchProducts()]);
      setItems(inv);
      setProducts(prods);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load inventory.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const openAdjust = (item) => {
    setAdjustTarget(item);
    setAdjustForm({ delta: '', movementType: 'restock', reason: '' });
  };

  const handleAdjustSubmit = async (e) => {
    e.preventDefault();
    const delta = parseInt(adjustForm.delta, 10);
    if (Number.isNaN(delta) || delta === 0) {
      toast.error('Enter a non-zero integer quantity change (e.g. 10 or -2).');
      return;
    }
    if (!adjustForm.reason.trim()) {
      toast.error('Adjustment reason is required for audit compliance.');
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
      toast.success('Stock adjusted and movement recorded.');
      setAdjustTarget(null);
      load();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setAdjusting(false);
    }
  };

  const handleCreateRecord = async (e) => {
    e.preventDefault();
    if (!createForm.product_id) {
      toast.error('Select a product.');
      return;
    }
    setCreating(true);
    try {
      await createInventoryItem({
        product_id: createForm.product_id,
        stock_quantity: Number(createForm.stock_quantity || 0),
        low_stock_threshold: Number(createForm.low_stock_threshold || 5),
        track_inventory: Boolean(createForm.track_inventory),
        allow_backorder: Boolean(createForm.allow_backorder),
      });
      toast.success('Inventory record initialized.');
      setCreateOpen(false);
      setCreateForm({
        product_id: '',
        stock_quantity: '0',
        low_stock_threshold: '5',
        track_inventory: true,
        allow_backorder: false,
      });
      load();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setCreating(false);
    }
  };

  const openConfig = (item) => {
    setConfigTarget(item);
    setConfigForm({
      track_inventory: item.track_inventory !== false,
      allow_backorder: Boolean(item.allow_backorder),
      low_stock_threshold: String(item.low_stock_threshold ?? 5),
    });
  };

  const handleSaveConfig = async (e) => {
    e.preventDefault();
    if (!configTarget) return;
    setSavingConfig(true);
    try {
      await updateInventoryConfig(configTarget.id, {
        track_inventory: Boolean(configForm.track_inventory),
        allow_backorder: Boolean(configForm.allow_backorder),
        low_stock_threshold: Math.max(0, Number(configForm.low_stock_threshold || 0)),
      });
      toast.success('Inventory settings updated.');
      setConfigTarget(null);
      load();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSavingConfig(false);
    }
  };

  const openHistory = async (item = null) => {
    setHistoryTitle(item ? `Stock Movements — ${item.product?.name}` : 'All Recent Stock Movements');
    setHistoryOpen(true);
    try {
      setMovements(await fetchInventoryMovements(item?.id || null));
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const untrackedProducts = products.filter(
    (p) => !items.some((i) => i.product_id === p.id && !i.variant_id)
  );

  const summaryCounts = items.reduce(
    (acc, i) => {
      const st = getInventoryStockStatus(i);
      if (st.code === 'in_stock') acc.inStock += 1;
      else if (st.code === 'low_stock') acc.lowStock += 1;
      else if (st.code === 'out_of_stock') acc.outOfStock += 1;
      else acc.other += 1;
      return acc;
    },
    { inStock: 0, lowStock: 0, outOfStock: 0, other: 0 }
  );

  const filtered = items.filter((i) => {
    const text = `${i.product?.name || ''} ${i.product?.sku || ''} ${i.variant?.variant_name || ''}`.toLowerCase();
    const matchesSearch = text.includes(search.trim().toLowerCase());
    const st = getInventoryStockStatus(i);
    const matchesFilter =
      filterMode === 'all' ||
      (filterMode === 'in_stock' && st.code === 'in_stock') ||
      (filterMode === 'low' && st.code === 'low_stock') ||
      (filterMode === 'out' && st.code === 'out_of_stock') ||
      (filterMode === 'untracked' && (st.code === 'untracked' || st.code === 'backorder'));
    return matchesSearch && matchesFilter;
  });

  const columns = [
    {
      key: 'product',
      label: 'Product / Variant',
      render: (i) => (
        <div>
          <p className="font-medium text-ivory">{i.product?.name || '—'}</p>
          <p className="text-xs text-taupe">
            {i.variant?.variant_name ? `Variant: ${i.variant.variant_name}` : 'Base Product'}
            {i.variant?.sku || i.product?.sku ? ` • SKU: ${i.variant?.sku || i.product?.sku}` : ''}
          </p>
        </div>
      ),
    },
    { key: 'stock_quantity', label: 'On Hand', cellClass: 'tabular-nums' },
    { key: 'reserved_quantity', label: 'Reserved', cellClass: 'tabular-nums text-taupe' },
    {
      key: 'available_quantity',
      label: 'Available',
      cellClass: 'tabular-nums font-semibold text-gold-light',
      render: (i) => {
        const st = getInventoryStockStatus(i);
        return st.availableQty ?? 0;
      },
    },
    { key: 'low_stock_threshold', label: 'Threshold', cellClass: 'tabular-nums text-cream' },
    {
      key: 'status',
      label: 'Stock State',
      render: (i) => {
        const st = getInventoryStockStatus(i);
        return (
          <div className="space-y-0.5">
            <StatusBadge tone={st.tone}>{st.label}</StatusBadge>
            {i.product?.is_active === false && (
              <p className="text-[11px] text-taupe">Product Inactive</p>
            )}
          </div>
        );
      },
    },
    {
      key: 'actions',
      label: 'Actions',
      render: (i) => (
        <div className="flex items-center gap-1.5">
          {canAdjust && (
            <>
              <Button variant="secondary" size="sm" onClick={() => openAdjust(i)}>
                <SlidersHorizontal className="w-3.5 h-3.5" /> Adjust
              </Button>
              <Button variant="ghost" size="sm" onClick={() => openConfig(i)} title="Stock settings">
                <Settings2 className="w-4 h-4" />
              </Button>
            </>
          )}
          <Button variant="ghost" size="sm" onClick={() => openHistory(i)} title="Movement history">
            <History className="w-4 h-4" />
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-xl bg-charcoal border border-gold-border/70 p-3.5">
          <p className="text-[11px] uppercase tracking-wider text-taupe">In Stock</p>
          <p className="text-2xl font-serif font-semibold text-success tabular-nums mt-0.5">{summaryCounts.inStock}</p>
        </div>
        <div className="rounded-xl bg-charcoal border border-gold-border/70 p-3.5">
          <p className="text-[11px] uppercase tracking-wider text-taupe">Low Stock</p>
          <p className="text-2xl font-serif font-semibold text-warning tabular-nums mt-0.5">{summaryCounts.lowStock}</p>
        </div>
        <div className="rounded-xl bg-charcoal border border-gold-border/70 p-3.5">
          <p className="text-[11px] uppercase tracking-wider text-taupe">Out of Stock</p>
          <p className="text-2xl font-serif font-semibold text-danger tabular-nums mt-0.5">{summaryCounts.outOfStock}</p>
        </div>
        <div className="rounded-xl bg-charcoal border border-gold-border/70 p-3.5">
          <p className="text-[11px] uppercase tracking-wider text-taupe">Products Without Record</p>
          <p className="text-2xl font-serif font-semibold text-gold-light tabular-nums mt-0.5">{untrackedProducts.length}</p>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search product or SKU..."
            className="max-w-xs"
          />
          <Select value={filterMode} onChange={(e) => setFilterMode(e.target.value)} className="w-48">
            <option value="all">All Stock Items</option>
            <option value="in_stock">In Stock Only</option>
            <option value="low">Low Stock Only</option>
            <option value="out">Out of Stock Only</option>
            <option value="untracked">Untracked / Backorder</option>
          </Select>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={() => openHistory(null)}>
            <History className="w-4 h-4" /> Movement Log
          </Button>
          {canAdjust && (
            <Button size="sm" onClick={() => setCreateOpen(true)}>
              <Plus className="w-4 h-4" /> Track Product Stock
            </Button>
          )}
        </div>
      </div>

      <ErrorBanner message={error} onRetry={load} />

      <DataTable
        columns={columns}
        rows={filtered}
        loading={loading}
        emptyTitle="No inventory records yet"
        emptyDescription="Initialize finished-product stock records to track available quantities and auditable stock movements."
      />

      {/* Adjust Stock Modal */}
      <Modal
        open={Boolean(adjustTarget)}
        title={`Adjust Stock — ${adjustTarget?.product?.name || ''}`}
        onClose={() => setAdjustTarget(null)}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleAdjustSubmit} className="space-y-4">
          <p className="text-xs text-cream">
            Current Stock: <strong className="text-ivory tabular-nums">{adjustTarget?.stock_quantity}</strong> (Available:{' '}
            <strong className="text-gold-light tabular-nums">{adjustTarget?.available_quantity}</strong>)
          </p>
          <FormField label="Movement Type" htmlFor="inv-type" required>
            <Select
              id="inv-type"
              value={adjustForm.movementType}
              onChange={(e) => setAdjustForm((f) => ({ ...f, movementType: e.target.value }))}
            >
              <option value="restock">Restock (+)</option>
              <option value="adjustment">Manual Adjustment (+/-)</option>
              <option value="wastage">Wastage / Spoilage (-)</option>
              <option value="return">Return (+)</option>
            </Select>
          </FormField>
          <FormField
            label="Quantity Change (+/-)"
            htmlFor="inv-delta"
            hint="Use positive numbers to add stock and negative numbers (e.g. -3) to deduct. Negative total stock is blocked."
            required
          >
            <Input
              id="inv-delta"
              type="number"
              value={adjustForm.delta}
              onChange={(e) => setAdjustForm((f) => ({ ...f, delta: e.target.value }))}
            />
          </FormField>
          <FormField label="Adjustment Reason" htmlFor="inv-reason" required>
            <Textarea
              id="inv-reason"
              rows={2}
              value={adjustForm.reason}
              onChange={(e) => setAdjustForm((f) => ({ ...f, reason: e.target.value }))}
              placeholder="e.g., Fresh morning batch baked / Damaged box"
            />
          </FormField>
          <div className="flex justify-end gap-3 pt-2">
            <Button variant="secondary" onClick={() => setAdjustTarget(null)}>
              Cancel
            </Button>
            <Button type="submit" loading={adjusting}>
              Confirm Adjustment
            </Button>
          </div>
        </form>
      </Modal>

      {/* Initialize Stock Modal */}
      <Modal open={createOpen} title="Initialize Product Inventory" onClose={() => setCreateOpen(false)} maxWidth="max-w-md">
        <form onSubmit={handleCreateRecord} className="space-y-4">
          <FormField
            label="Product"
            htmlFor="init-prod"
            hint={untrackedProducts.length === 0 ? 'All products already have base inventory records.' : `${untrackedProducts.length} product(s) pending stock setup.`}
            required
          >
            <Select
              id="init-prod"
              value={createForm.product_id}
              onChange={(e) => setCreateForm((f) => ({ ...f, product_id: e.target.value }))}
            >
              <option value="">Select Product</option>
              {(untrackedProducts.length > 0 ? untrackedProducts : products).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </Select>
          </FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Initial Quantity" htmlFor="init-qty">
              <Input
                id="init-qty"
                type="number"
                min="0"
                value={createForm.stock_quantity}
                onChange={(e) => setCreateForm((f) => ({ ...f, stock_quantity: e.target.value }))}
              />
            </FormField>
            <FormField label="Low-Stock Threshold" htmlFor="init-thresh">
              <Input
                id="init-thresh"
                type="number"
                min="0"
                value={createForm.low_stock_threshold}
                onChange={(e) => setCreateForm((f) => ({ ...f, low_stock_threshold: e.target.value }))}
              />
            </FormField>
          </div>
          <div className="space-y-2.5 pt-1">
            <Toggle
              id="init-track"
              label="Track Stock Quantity"
              description="Deduct and enforce stock limits for orders."
              checked={createForm.track_inventory}
              onChange={(v) => setCreateForm((f) => ({ ...f, track_inventory: v }))}
            />
            <Toggle
              id="init-backorder"
              label="Allow Made-to-Order Backorders"
              description="Permit ordering as Made to Order even at 0 stock."
              checked={createForm.allow_backorder}
              onChange={(v) => setCreateForm((f) => ({ ...f, allow_backorder: v }))}
            />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <Button variant="secondary" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={creating}>
              Create Record
            </Button>
          </div>
        </form>
      </Modal>

      {/* Configure Stock Settings Modal */}
      <Modal
        open={Boolean(configTarget)}
        title={`Stock Settings — ${configTarget?.product?.name || ''}`}
        onClose={() => setConfigTarget(null)}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleSaveConfig} className="space-y-4">
          <FormField label="Low-Stock Threshold" htmlFor="cfg-thresh" required>
            <Input
              id="cfg-thresh"
              type="number"
              min="0"
              value={configForm.low_stock_threshold}
              onChange={(e) => setConfigForm((f) => ({ ...f, low_stock_threshold: e.target.value }))}
            />
          </FormField>
          <Toggle
            id="cfg-track"
            label="Track Stock Quantity"
            description="When enabled, 0 available stock marks the item Out of Stock."
            checked={configForm.track_inventory}
            onChange={(v) => setConfigForm((f) => ({ ...f, track_inventory: v }))}
          />
          <Toggle
            id="cfg-backorder"
            label="Allow Made-to-Order Backorders"
            description="Show as Made to Order when available quantity reaches 0."
            checked={configForm.allow_backorder}
            onChange={(v) => setConfigForm((f) => ({ ...f, allow_backorder: v }))}
          />
          <div className="flex justify-end gap-3 pt-2">
            <Button variant="secondary" onClick={() => setConfigTarget(null)}>
              Cancel
            </Button>
            <Button type="submit" loading={savingConfig}>
              Save Settings
            </Button>
          </div>
        </form>
      </Modal>

      {/* Movement History Modal */}
      <Modal open={historyOpen} title={historyTitle} onClose={() => setHistoryOpen(false)} maxWidth="max-w-3xl">
        {movements.length === 0 ? (
          <p className="text-sm text-taupe">No stock movements recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-gold-border text-gold-light uppercase">
                  <th className="py-2 pr-3">Timestamp</th>
                  <th className="py-2 pr-3">Product</th>
                  <th className="py-2 pr-3">Type</th>
                  <th className="py-2 pr-3">Delta</th>
                  <th className="py-2 pr-3">Before → After</th>
                  <th className="py-2 pr-3">Reason</th>
                  <th className="py-2">Actor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gold-border/40">
                {movements.map((m) => (
                  <tr key={m.id}>
                    <td className="py-2.5 pr-3 text-taupe whitespace-nowrap">{formatDateTime(m.created_at)}</td>
                    <td className="py-2.5 pr-3 text-ivory">{m.product?.name}</td>
                    <td className="py-2.5 pr-3 capitalize">{m.movement_type}</td>
                    <td className={`py-2.5 pr-3 font-semibold tabular-nums ${m.quantity_delta >= 0 ? 'text-success' : 'text-danger'}`}>
                      {m.quantity_delta >= 0 ? `+${m.quantity_delta}` : m.quantity_delta}
                    </td>
                    <td className="py-2.5 pr-3 tabular-nums">
                      {m.previous_quantity} → {m.new_quantity}
                    </td>
                    <td className="py-2.5 pr-3 text-cream">{m.reason}</td>
                    <td className="py-2.5 text-taupe">{m.actor?.full_name || m.actor?.email || 'System'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Modal>
    </div>
  );
}
