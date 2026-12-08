import { useCallback, useEffect, useState } from 'react';
import { Plus, Pencil, Trash2, Power } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useConfirm } from '../../hooks/useConfirm';
import { deleteCategorySafe, fetchCategories, saveCategory } from '../../services/catalogService';
import { deleteBucketImage, uploadBucketImage } from '../../services/storageService';
import { Button, ConfirmDialog, ErrorBanner, Modal, StatusBadge } from '../../components/common/UI';
import { DataTable } from '../../components/tables/DataTable';
import { FormField, ImageUploadButton, Input, Select, Textarea, Toggle } from '../../components/forms/FormControls';
import { getErrorMessage, slugify } from '../../utils/formatters';

const EMPTY_FORM = {
  name: '',
  slug: '',
  parent_id: '',
  description: '',
  image_url: '',
  image_storage_path: '',
  display_order: 0,
  is_active: true,
};

export function CategoriesPage() {
  const { hasPermission } = useAuth();
  const canManage = hasPermission('categories.manage');
  const toast = useToast();
  const { dialog, confirm } = useConfirm();

  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await fetchCategories();
      setRows(data);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load categories.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setModalOpen(true);
  };

  const openEdit = (cat) => {
    setEditing(cat);
    setForm({
      name: cat.name || '',
      slug: cat.slug || '',
      parent_id: cat.parent_id || '',
      description: cat.description || '',
      image_url: cat.image_url || '',
      image_storage_path: cat.image_storage_path || '',
      display_order: cat.display_order ?? 0,
      is_active: cat.is_active ?? true,
    });
    setModalOpen(true);
  };

  const handleImageUpload = async (file) => {
    setUploading(true);
    try {
      const res = await uploadBucketImage({ bucket: 'category-images', folder: 'categories', file });
      if (form.image_storage_path) {
        deleteBucketImage({ bucket: 'category-images', storagePath: form.image_storage_path }).catch(() => {});
      }
      setForm((f) => ({ ...f, image_url: res.image_url, image_storage_path: res.storage_path }));
      toast.success('Category image uploaded.');
    } catch (err) {
      toast.error(getErrorMessage(err, 'Image upload failed.'));
    } finally {
      setUploading(false);
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) {
      toast.error('Category name is required.');
      return;
    }
    const finalSlug = (form.slug || slugify(form.name)).trim();
    if (!finalSlug) {
      toast.error('Slug is required.');
      return;
    }
    setSaving(true);
    try {
      await saveCategory(
        {
          name: form.name.trim(),
          slug: finalSlug,
          parent_id: form.parent_id || null,
          description: form.description.trim() || null,
          image_url: form.image_url || null,
          image_storage_path: form.image_storage_path || null,
          display_order: Number(form.display_order || 0),
          is_active: Boolean(form.is_active),
        },
        editing?.id || null
      );
      toast.success(editing ? 'Category updated.' : 'Category created.');
      setModalOpen(false);
      await load();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to save category.'));
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (cat) => {
    try {
      await saveCategory({ is_active: !cat.is_active }, cat.id);
      toast.success(`Category ${cat.is_active ? 'deactivated' : 'activated'}.`);
      load();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const handleDelete = async (cat) => {
    const ok = await confirm({
      title: 'Delete Category',
      message: `Delete "${cat.name}"? Deletion is blocked if any products or subcategories reference this category.`,
      confirmLabel: 'Delete',
      danger: true,
    });
    if (!ok) return;
    try {
      await deleteCategorySafe(cat.id);
      toast.success('Category deleted.');
      load();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const parentMap = Object.fromEntries(rows.map((r) => [r.id, r.name]));
  const filtered = rows.filter((r) =>
    `${r.name} ${r.slug}`.toLowerCase().includes(search.trim().toLowerCase())
  );

  const columns = [
    {
      key: 'name',
      label: 'Category',
      render: (r) => (
        <div className="flex items-center gap-3">
          {r.image_url ? (
            <img src={r.image_url} alt={r.name} className="w-10 h-10 rounded object-cover border border-gold-border" />
          ) : (
            <div className="w-10 h-10 rounded bg-raised border border-gold-border flex items-center justify-center text-xs text-taupe">
              —
            </div>
          )}
          <div>
            <p className="font-medium text-ivory">{r.name}</p>
            <p className="text-xs text-taupe">{r.slug}</p>
          </div>
        </div>
      ),
    },
    {
      key: 'parent_id',
      label: 'Parent Category',
      render: (r) => (r.parent_id ? parentMap[r.parent_id] || '—' : <span className="text-taupe">Top-level</span>),
    },
    { key: 'display_order', label: 'Order', cellClass: 'tabular-nums' },
    {
      key: 'is_active',
      label: 'Status',
      render: (r) => (
        <StatusBadge tone={r.is_active ? 'success' : 'neutral'}>
          {r.is_active ? 'Active' : 'Inactive'}
        </StatusBadge>
      ),
    },
    {
      key: 'actions',
      label: 'Actions',
      render: (r) =>
        canManage ? (
          <div className="flex items-center gap-1.5">
            <Button variant="ghost" size="sm" onClick={() => openEdit(r)} title="Edit">
              <Pencil className="w-4 h-4" />
            </Button>
            <Button variant="ghost" size="sm" onClick={() => handleToggleActive(r)} title="Toggle Active">
              <Power className="w-4 h-4" />
            </Button>
            <Button variant="ghost" size="sm" onClick={() => handleDelete(r)} title="Delete" className="text-danger">
              <Trash2 className="w-4 h-4" />
            </Button>
          </div>
        ) : (
          <span className="text-xs text-taupe">View only</span>
        ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search categories by name or slug..."
          className="max-w-xs"
          aria-label="Search categories"
        />
        {canManage && (
          <Button onClick={openCreate}>
            <Plus className="w-4 h-4" /> Add Category
          </Button>
        )}
      </div>

      <ErrorBanner message={error} onRetry={load} />

      <DataTable
        columns={columns}
        rows={filtered}
        loading={loading}
        emptyTitle="No categories yet"
        emptyDescription="Create bakery categories (such as Cakes, Pastries, Cupcakes, Brownies, Desserts) and optional subcategories."
      />

      <Modal open={modalOpen} title={editing ? 'Edit Category' : 'New Category'} onClose={() => setModalOpen(false)}>
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Category Name" htmlFor="cat-name" required>
              <Input
                id="cat-name"
                value={form.name}
                onChange={(e) => {
                  const name = e.target.value;
                  setForm((f) => ({
                    ...f,
                    name,
                    slug: editing ? f.slug : slugify(name),
                  }));
                }}
              />
            </FormField>
            <FormField label="Slug" htmlFor="cat-slug" required>
              <Input id="cat-slug" value={form.slug} onChange={(e) => setForm((f) => ({ ...f, slug: slugify(e.target.value) }))} />
            </FormField>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Parent Category (Optional)" htmlFor="cat-parent">
              <Select
                id="cat-parent"
                value={form.parent_id}
                onChange={(e) => setForm((f) => ({ ...f, parent_id: e.target.value }))}
              >
                <option value="">Top-level Category</option>
                {rows
                  .filter((c) => !editing || c.id !== editing.id)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
              </Select>
            </FormField>
            <FormField label="Display Order" htmlFor="cat-order">
              <Input
                id="cat-order"
                type="number"
                value={form.display_order}
                onChange={(e) => setForm((f) => ({ ...f, display_order: e.target.value }))}
              />
            </FormField>
          </div>

          <FormField label="Description" htmlFor="cat-desc">
            <Textarea
              id="cat-desc"
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
            />
          </FormField>

          <FormField label="Category Image" hint="Stored in Supabase category-images bucket (max 5 MB).">
            <div className="flex items-center gap-4">
              {form.image_url && (
                <img src={form.image_url} alt={form.name || 'Category preview'} className="w-16 h-16 rounded-lg object-cover border border-gold-border" />
              )}
              <ImageUploadButton onFileSelect={handleImageUpload} loading={uploading} />
              {form.image_url && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setForm((f) => ({ ...f, image_url: '', image_storage_path: '' }))}
                >
                  Remove
                </Button>
              )}
            </div>
          </FormField>

          <Toggle
            id="cat-active"
            label="Active Category"
            description="Inactive categories remain preserved for historical products."
            checked={form.is_active}
            onChange={(val) => setForm((f) => ({ ...f, is_active: val }))}
          />

          <div className="flex justify-end gap-3 pt-2">
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              {editing ? 'Update Category' : 'Create Category'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog dialog={dialog} />
    </div>
  );
}
