import { useCallback, useEffect, useState } from 'react';
import { Plus, Pencil, Trash2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useConfirm } from '../../hooks/useConfirm';
import { deleteBanner, fetchBanners, saveBanner } from '../../services/operationsService';
import { deleteBucketImage, uploadBucketImage } from '../../services/storageService';
import { Button, ConfirmDialog, ErrorBanner, Modal, StatusBadge } from '../../components/common/UI';
import { DataTable } from '../../components/tables/DataTable';
import { FormField, ImageUploadButton, Input, Textarea, Toggle } from '../../components/forms/FormControls';
import { formatDate, getErrorMessage, toDateTimeLocalValue } from '../../utils/formatters';

const EMPTY_BANNER = {
  title: '',
  short_description: '',
  image_url: '',
  image_storage_path: '',
  alt_text: '',
  link_destination: '',
  start_at: '',
  end_at: '',
  display_order: 0,
  is_active: true,
};

export function BannersPage() {
  const { hasPermission } = useAuth();
  const canManage = hasPermission('banners.manage');
  const toast = useToast();
  const { dialog, confirm } = useConfirm();

  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_BANNER);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setRows(await fetchBanners());
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load promotional banners.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleUpload = async (file) => {
    setUploading(true);
    try {
      const res = await uploadBucketImage({ bucket: 'banner-images', folder: 'banners', file });
      if (form.image_storage_path) {
        deleteBucketImage({ bucket: 'banner-images', storagePath: form.image_storage_path }).catch(() => {});
      }
      setForm((f) => ({ ...f, image_url: res.image_url, image_storage_path: res.storage_path }));
      toast.success('Banner image uploaded.');
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setUploading(false);
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.title.trim()) {
      toast.error('Banner title is required.');
      return;
    }
    if (form.start_at && form.end_at && new Date(form.end_at) < new Date(form.start_at)) {
      toast.error('End date must be on or after start date.');
      return;
    }
    setSaving(true);
    try {
      await saveBanner(
        {
          title: form.title.trim(),
          short_description: form.short_description.trim() || null,
          image_url: form.image_url || null,
          image_storage_path: form.image_storage_path || null,
          alt_text: form.alt_text.trim(),
          link_destination: form.link_destination.trim() || null,
          start_at: form.start_at ? new Date(form.start_at).toISOString() : null,
          end_at: form.end_at ? new Date(form.end_at).toISOString() : null,
          display_order: Number(form.display_order || 0),
          is_active: Boolean(form.is_active),
        },
        editing?.id || null
      );
      toast.success(editing ? 'Banner updated.' : 'Banner created.');
      setModalOpen(false);
      load();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (b) => {
    const ok = await confirm({
      title: 'Delete Banner',
      message: `Remove promotional banner "${b.title}"?`,
      confirmLabel: 'Delete',
      danger: true,
    });
    if (!ok) return;
    try {
      await deleteBanner(b.id);
      if (b.image_storage_path) {
        deleteBucketImage({ bucket: 'banner-images', storagePath: b.image_storage_path }).catch(() => {});
      }
      toast.success('Banner deleted.');
      load();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const columns = [
    {
      key: 'title',
      label: 'Banner',
      render: (b) => (
        <div className="flex items-center gap-3">
          {b.image_url ? (
            <img src={b.image_url} alt={b.alt_text || b.title} className="w-16 h-10 rounded object-cover border border-gold-border" />
          ) : (
            <div className="w-16 h-10 rounded bg-raised border border-gold-border flex items-center justify-center text-xs text-taupe">
              No img
            </div>
          )}
          <div>
            <p className="font-medium text-ivory">{b.title}</p>
            <p className="text-xs text-taupe truncate max-w-xs">{b.short_description || '—'}</p>
          </div>
        </div>
      ),
    },
    { key: 'link_destination', label: 'Destination', render: (b) => b.link_destination || '—' },
    {
      key: 'schedule',
      label: 'Schedule',
      render: (b) => (b.start_at || b.end_at ? `${formatDate(b.start_at)} → ${formatDate(b.end_at)}` : 'Always'),
    },
    { key: 'display_order', label: 'Order', cellClass: 'tabular-nums' },
    {
      key: 'is_active',
      label: 'Status',
      render: (b) => <StatusBadge tone={b.is_active ? 'success' : 'neutral'}>{b.is_active ? 'Active' : 'Inactive'}</StatusBadge>,
    },
    {
      key: 'actions',
      label: 'Actions',
      render: (b) =>
        canManage ? (
          <div className="flex items-center gap-1.5">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setEditing(b);
                setForm({
                  title: b.title || '',
                  short_description: b.short_description || '',
                  image_url: b.image_url || '',
                  image_storage_path: b.image_storage_path || '',
                  alt_text: b.alt_text || '',
                  link_destination: b.link_destination || '',
                  start_at: toDateTimeLocalValue(b.start_at),
                  end_at: toDateTimeLocalValue(b.end_at),
                  display_order: b.display_order ?? 0,
                  is_active: Boolean(b.is_active),
                });
                setModalOpen(true);
              }}
            >
              <Pencil className="w-4 h-4" />
            </Button>
            <Button variant="ghost" size="sm" className="text-danger" onClick={() => handleDelete(b)}>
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
      <div className="flex justify-between items-center gap-3">
        <p className="text-xs text-taupe">Manage homepage and campaign banners ready for the future storefront.</p>
        {canManage && (
          <Button
            onClick={() => {
              setEditing(null);
              setForm(EMPTY_BANNER);
              setModalOpen(true);
            }}
          >
            <Plus className="w-4 h-4" /> Add Banner
          </Button>
        )}
      </div>

      <ErrorBanner message={error} onRetry={load} />

      <DataTable
        columns={columns}
        rows={rows}
        loading={loading}
        emptyTitle="No promotional banners"
        emptyDescription="Create seasonal or signature showcase banners with schedule dates and accessible alt text."
      />

      <Modal open={modalOpen} title={editing ? 'Edit Banner' : 'New Promotional Banner'} onClose={() => setModalOpen(false)}>
        <form onSubmit={handleSave} className="space-y-4">
          <FormField label="Banner Title" htmlFor="bn-title" required>
            <Input id="bn-title" value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} />
          </FormField>
          <FormField label="Short Description" htmlFor="bn-desc">
            <Textarea id="bn-desc" rows={2} value={form.short_description} onChange={(e) => setForm((f) => ({ ...f, short_description: e.target.value }))} />
          </FormField>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Alt Text (Accessibility)" htmlFor="bn-alt">
              <Input id="bn-alt" value={form.alt_text} onChange={(e) => setForm((f) => ({ ...f, alt_text: e.target.value }))} />
            </FormField>
            <FormField label="Link Destination" htmlFor="bn-link">
              <Input id="bn-link" value={form.link_destination} onChange={(e) => setForm((f) => ({ ...f, link_destination: e.target.value }))} placeholder="/collections/cakes" />
            </FormField>
            <FormField label="Start Date/Time" htmlFor="bn-start">
              <Input id="bn-start" type="datetime-local" value={form.start_at} onChange={(e) => setForm((f) => ({ ...f, start_at: e.target.value }))} />
            </FormField>
            <FormField label="End Date/Time" htmlFor="bn-end">
              <Input id="bn-end" type="datetime-local" value={form.end_at} onChange={(e) => setForm((f) => ({ ...f, end_at: e.target.value }))} />
            </FormField>
            <FormField label="Display Order" htmlFor="bn-order">
              <Input id="bn-order" type="number" value={form.display_order} onChange={(e) => setForm((f) => ({ ...f, display_order: e.target.value }))} />
            </FormField>
          </div>
          <FormField label="Banner Image">
            <div className="flex items-center gap-4">
              {form.image_url && <img src={form.image_url} alt={form.alt_text || 'Banner preview'} className="w-28 h-16 object-cover rounded border border-gold-border" />}
              <ImageUploadButton onFileSelect={handleUpload} loading={uploading} />
            </div>
          </FormField>
          <Toggle id="bn-active" label="Active Banner" checked={form.is_active} onChange={(v) => setForm((f) => ({ ...f, is_active: v }))} />
          <div className="flex justify-end gap-3 pt-2">
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              {editing ? 'Update Banner' : 'Create Banner'}
            </Button>
          </div>
        </form>
      </Modal>
      <ConfirmDialog dialog={dialog} />
    </div>
  );
}
