import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Plus, Pencil, Power } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { fetchCategories, fetchProducts, toggleProductActive } from '../../services/catalogService';
import { Button, ErrorBanner, StatusBadge } from '../../components/common/UI';
import { DataTable } from '../../components/tables/DataTable';
import { Input, Select } from '../../components/forms/FormControls';
import { formatCurrency, getErrorMessage } from '../../utils/formatters';
import { getProductAvailability } from '../../utils/pricing';

export function ProductsPage() {
  const { hasPermission } = useAuth();
  const canManage = hasPermission('products.manage');
  const toast = useToast();
  const navigate = useNavigate();

  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [prods, cats] = await Promise.all([fetchProducts(), fetchCategories()]);
      setProducts(prods);
      setCategories(cats);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load products.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleToggle = async (product) => {
    try {
      await toggleProductActive(product.id, !product.is_active);
      toast.success(`Product ${product.is_active ? 'deactivated' : 'activated'}.`);
      load();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const filtered = products.filter((p) => {
    const matchesSearch = `${p.name} ${p.sku || ''} ${p.slug}`
      .toLowerCase()
      .includes(search.trim().toLowerCase());
    const matchesCat = !categoryFilter || p.category_id === categoryFilter || p.subcategory_id === categoryFilter;
    const matchesStatus =
      statusFilter === 'all' || (statusFilter === 'active' ? p.is_active : !p.is_active);
    return matchesSearch && matchesCat && matchesStatus;
  });

  const columns = [
    {
      key: 'name',
      label: 'Product',
      render: (p) => {
        const primaryImg =
          (p.product_images || []).find((i) => i.is_primary) || (p.product_images || [])[0];
        return (
          <div className="flex items-center gap-3">
            {primaryImg ? (
              <img
                src={primaryImg.image_url}
                alt={p.name}
                className="w-11 h-11 rounded object-cover border border-gold-border shrink-0"
              />
            ) : (
              <div className="w-11 h-11 rounded bg-raised border border-gold-border flex items-center justify-center text-xs text-taupe shrink-0">
                —
              </div>
            )}
            <div>
              <Link to={`/admin/products/${p.id}`} className="font-medium text-ivory hover:text-gold-light">
                {p.name}
              </Link>
              <p className="text-xs text-taupe">
                {p.sku ? `SKU: ${p.sku}` : p.slug}
              </p>
            </div>
          </div>
        );
      },
    },
    {
      key: 'category',
      label: 'Category',
      render: (p) => (
        <div className="text-xs">
          <p className="text-ivory">{p.category?.name || '—'}</p>
          {p.subcategory?.name && <p className="text-taupe">{p.subcategory.name}</p>}
        </div>
      ),
    },
    {
      key: 'price',
      label: 'Selling / MRP',
      cellClass: 'tabular-nums',
      render: (p) => (
        <div>
          <p className="text-gold-light font-medium">{formatCurrency(p.selling_price)}</p>
          {p.mrp && <p className="text-xs text-taupe line-through">{formatCurrency(p.mrp)}</p>}
        </div>
      ),
    },
    {
      key: 'options',
      label: 'Options',
      render: (p) => (
        <div className="flex flex-wrap gap-1 text-xs">
          {(p.product_variants || []).length > 0 && (
            <StatusBadge tone="neutral">{p.product_variants.length} variants</StatusBadge>
          )}
          {p.is_customizable && <StatusBadge tone="gold">Custom</StatusBadge>}
          {p.supports_eggless && <StatusBadge tone="success">Eggless</StatusBadge>}
        </div>
      ),
    },
    {
      key: 'stock',
      label: 'Stock Status',
      render: (p) => {
        const invList = p.inventory_items || [];
        const tracked = invList.filter((i) => i.track_inventory !== false);
        const totalAvail = tracked.reduce((sum, i) => sum + Number(i.available_quantity ?? Math.max((i.stock_quantity || 0) - (i.reserved_quantity || 0), 0)), 0);
        const avail = getProductAvailability({ ...p, is_active: true });
        if (invList.length === 0) {
          return <StatusBadge tone="neutral">Untracked (Available)</StatusBadge>;
        }
        const tone =
          avail.status === 'out_of_stock'
            ? 'danger'
            : avail.status === 'low_stock' || avail.status === 'backorder'
            ? 'warning'
            : tracked.length === 0
            ? 'neutral'
            : 'success';
        return (
          <div className="space-y-0.5">
            <StatusBadge tone={tone}>{avail.label}</StatusBadge>
            {tracked.length > 0 && (
              <p className="text-[11px] text-taupe tabular-nums">{totalAvail} available</p>
            )}
          </div>
        );
      },
    },
    {
      key: 'is_active',
      label: 'Status',
      render: (p) => (
        <StatusBadge tone={p.is_active ? 'success' : 'neutral'}>
          {p.is_active ? 'Active' : 'Inactive'}
        </StatusBadge>
      ),
    },
    {
      key: 'actions',
      label: 'Actions',
      render: (p) => (
        <div className="flex items-center gap-1.5">
          <Button variant="ghost" size="sm" onClick={() => navigate(`/admin/products/${p.id}`)} title="View / Edit">
            <Pencil className="w-4 h-4" />
          </Button>
          {canManage && (
            <Button variant="ghost" size="sm" onClick={() => handleToggle(p)} title="Activate / Deactivate">
              <Power className="w-4 h-4" />
            </Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search products by name, SKU, slug..."
            className="max-w-xs"
          />
          <Select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} className="w-48">
            <option value="">All Categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
          <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="w-36">
            <option value="all">All Status</option>
            <option value="active">Active Only</option>
            <option value="inactive">Inactive Only</option>
          </Select>
        </div>

        {canManage && (
          <Button onClick={() => navigate('/admin/products/new')}>
            <Plus className="w-4 h-4" /> Add Product
          </Button>
        )}
      </div>

      <ErrorBanner message={error} onRetry={load} />

      <DataTable
        columns={columns}
        rows={filtered}
        loading={loading}
        emptyTitle="No products found"
        emptyDescription="Add bakery products once categories and confirmed product details are ready."
      />
    </div>
  );
}
