import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Plus, Star, Trash2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import {
  addProductImage,
  deleteCustomizationOption,
  deleteProductImage,
  deleteProductVariant,
  fetchCategories,
  fetchProductById,
  fetchSuppliers,
  saveCustomizationOption,
  saveProduct,
  saveProductVariant,
  setPrimaryProductImage,
  updateProductImageMeta,
} from '../../services/catalogService';
import { fetchTaxConfigurations } from '../../services/operationsService';
import { deleteBucketImage, uploadBucketImage } from '../../services/storageService';
import { Button, Card, ErrorBanner, LoadingState, StatusBadge } from '../../components/common/UI';
import { FormField, ImageUploadButton, Input, Select, Textarea, Toggle } from '../../components/forms/FormControls';
import { getErrorMessage, slugify, toDateTimeLocalValue } from '../../utils/formatters';
import { validateProductPricing } from '../../utils/validators';

const INITIAL_PRODUCT = {
  category_id: '',
  subcategory_id: '',
  supplier_id: '',
  name: '',
  slug: '',
  sku: '',
  hsn_code: '',
  short_description: '',
  description: '',
  selling_price: '',
  mrp: '',
  discount_type: 'percentage',
  discount_value: '',
  discount_start_at: '',
  discount_end_at: '',
  discount_active: false,
  tax_configuration_id: '',
  is_active: true,
  is_featured: false,
  is_bestseller: false,
  is_customizable: false,
  supports_eggless: false,
  supports_photo_cake: false,
  prep_time_hours: '',
  ingredients: '',
  allergens: '',
  storage_instructions: '',
};

const EMPTY_VARIANT = {
  variant_name: '',
  sku: '',
  weight_label: '',
  weight_grams: '',
  flavour: '',
  is_eggless: false,
  price_adjustment: '0',
  selling_price_override: '',
  is_available: true,
  is_active: true,
  display_order: 0,
};

const EMPTY_OPTION = {
  option_key: '',
  option_label: '',
  field_type: 'select',
  is_required: false,
  max_length: '',
  extra_price: '0',
  choices_text: '',
  is_active: true,
  display_order: 0,
};

export function ProductFormPage() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const toast = useToast();
  const { hasPermission } = useAuth();
  const canManage = hasPermission('products.manage');

  const [form, setForm] = useState(INITIAL_PRODUCT);
  const [errors, setErrors] = useState({});
  const [categories, setCategories] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [taxes, setTaxes] = useState([]);
  const [images, setImages] = useState([]);
  const [variants, setVariants] = useState([]);
  const [customOptions, setCustomOptions] = useState([]);
  const [variantForm, setVariantForm] = useState(EMPTY_VARIANT);
  const [optionForm, setOptionForm] = useState(EMPTY_OPTION);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingImg, setUploadingImg] = useState(false);
  const [pageError, setPageError] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setPageError('');
    try {
      const [cats, sups, taxList] = await Promise.all([
        fetchCategories(),
        fetchSuppliers().catch(() => []),
        fetchTaxConfigurations().catch(() => []),
      ]);
      setCategories(cats);
      setSuppliers(sups);
      setTaxes(taxList);

      if (isEdit) {
        const prod = await fetchProductById(id);
        setForm({
          category_id: prod.category_id || '',
          subcategory_id: prod.subcategory_id || '',
          supplier_id: prod.supplier_id || '',
          name: prod.name || '',
          slug: prod.slug || '',
          sku: prod.sku || '',
          hsn_code: prod.hsn_code || '',
          short_description: prod.short_description || '',
          description: prod.description || '',
          selling_price: prod.selling_price ?? '',
          mrp: prod.mrp ?? '',
          discount_type: prod.discount_type || 'percentage',
          discount_value: prod.discount_value ?? '',
          discount_start_at: toDateTimeLocalValue(prod.discount_start_at),
          discount_end_at: toDateTimeLocalValue(prod.discount_end_at),
          discount_active: Boolean(prod.discount_active),
          tax_configuration_id: prod.tax_configuration_id || '',
          is_active: Boolean(prod.is_active),
          is_featured: Boolean(prod.is_featured),
          is_bestseller: Boolean(prod.is_bestseller),
          is_customizable: Boolean(prod.is_customizable),
          supports_eggless: Boolean(prod.supports_eggless),
          supports_photo_cake: Boolean(prod.supports_photo_cake),
          prep_time_hours: prod.prep_time_hours ?? '',
          ingredients: prod.ingredients || '',
          allergens: prod.allergens || '',
          storage_instructions: prod.storage_instructions || '',
        });
        setImages(prod.product_images || []);
        setVariants(prod.product_variants || []);
        setCustomOptions(prod.product_customization_options || []);
      }
    } catch (err) {
      setPageError(getErrorMessage(err, 'Failed to load product details.'));
    } finally {
      setLoading(false);
    }
  }, [id, isEdit]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSubmitProduct = async (e) => {
    e.preventDefault();
    const nextErrors = validateProductPricing(form);
    if (!form.name.trim()) nextErrors.name = 'Product name is required.';
    if (!form.category_id) nextErrors.category_id = 'Select a category.';
    if (!(form.slug || slugify(form.name))) nextErrors.slug = 'Slug is required.';

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      toast.error('Please fix the highlighted form errors.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        category_id: form.category_id,
        subcategory_id: form.subcategory_id || null,
        supplier_id: form.supplier_id || null,
        name: form.name.trim(),
        slug: (form.slug || slugify(form.name)).trim(),
        sku: form.sku.trim() || null,
        hsn_code: form.hsn_code.trim() || null,
        short_description: form.short_description.trim() || null,
        description: form.description.trim() || null,
        selling_price: Number(form.selling_price),
        mrp: form.mrp !== '' ? Number(form.mrp) : null,
        discount_type: form.discount_active ? form.discount_type : null,
        discount_value: form.discount_active && form.discount_value !== '' ? Number(form.discount_value) : null,
        discount_start_at: form.discount_start_at ? new Date(form.discount_start_at).toISOString() : null,
        discount_end_at: form.discount_end_at ? new Date(form.discount_end_at).toISOString() : null,
        discount_active: Boolean(form.discount_active),
        tax_configuration_id: form.tax_configuration_id || null,
        is_active: Boolean(form.is_active),
        is_featured: Boolean(form.is_featured),
        is_bestseller: Boolean(prodBool(form.is_bestseller)),
        is_customizable: Boolean(form.is_customizable),
        supports_eggless: Boolean(form.supports_eggless),
        supports_photo_cake: Boolean(form.supports_photo_cake),
        prep_time_hours: form.prep_time_hours !== '' ? Number(form.prep_time_hours) : null,
        ingredients: form.ingredients.trim() || null,
        allergens: form.allergens.trim() || null,
        storage_instructions: form.storage_instructions.trim() || null,
      };

      const saved = await saveProduct(payload, isEdit ? id : null);
      toast.success(isEdit ? 'Product updated.' : 'Product created. You can now add images and variants.');
      if (!isEdit) {
        navigate(`/admin/products/${saved.id}`, { replace: true });
      } else {
        loadData();
      }
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to save product.'));
    } finally {
      setSaving(false);
    }
  };

  const handleImageUpload = async (file) => {
    if (!isEdit) return;
    setUploadingImg(true);
    try {
      const uploaded = await uploadBucketImage({ bucket: 'product-images', folder: id, file });
      const created = await addProductImage({
        product_id: id,
        storage_path: uploaded.storage_path,
        image_url: uploaded.image_url,
        alt_text: form.name || file.name,
        display_order: images.length,
        is_primary: images.length === 0,
      });
      setImages((prev) => [...prev, created]);
      toast.success('Product image added.');
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to upload product image.'));
    } finally {
      setUploadingImg(false);
    }
  };

  const handleSetPrimary = async (imageId) => {
    try {
      await setPrimaryProductImage(id, imageId);
      setImages((prev) => prev.map((img) => ({ ...img, is_primary: img.id === imageId })));
      toast.success('Primary image updated.');
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const handleDeleteImage = async (img) => {
    try {
      await deleteProductImage(img.id);
      await deleteBucketImage({ bucket: 'product-images', storagePath: img.storage_path }).catch(() => {});
      setImages((prev) => prev.filter((item) => item.id !== img.id));
      toast.success('Image removed.');
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const handleAddVariant = async (e) => {
    e.preventDefault();
    if (!variantForm.variant_name.trim()) {
      toast.error('Variant name is required (e.g., 1 kg Chocolate Truffle).');
      return;
    }
    try {
      const created = await saveProductVariant({
        product_id: id,
        variant_name: variantForm.variant_name.trim(),
        sku: variantForm.sku.trim() || null,
        weight_label: variantForm.weight_label.trim() || null,
        weight_grams: variantForm.weight_grams !== '' ? Number(variantForm.weight_grams) : null,
        flavour: variantForm.flavour.trim() || null,
        is_eggless: Boolean(variantForm.is_eggless),
        price_adjustment: Number(variantForm.price_adjustment || 0),
        selling_price_override:
          variantForm.selling_price_override !== '' ? Number(variantForm.selling_price_override) : null,
        is_available: Boolean(variantForm.is_available),
        is_active: Boolean(variantForm.is_active),
        display_order: variants.length,
      });
      setVariants((prev) => [...prev, created]);
      setVariantForm(EMPTY_VARIANT);
      toast.success('Variant added.');
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const handleAddOption = async (e) => {
    e.preventDefault();
    if (!optionForm.option_label.trim()) {
      toast.error('Customization option label is required.');
      return;
    }
    try {
      const choices = optionForm.choices_text
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const created = await saveCustomizationOption({
        product_id: id,
        option_key: (optionForm.option_key || slugify(optionForm.option_label)).replace(/-/g, '_'),
        option_label: optionForm.option_label.trim(),
        field_type: optionForm.field_type,
        is_required: Boolean(optionForm.is_required),
        max_length: optionForm.max_length !== '' ? Number(optionForm.max_length) : null,
        extra_price: Number(optionForm.extra_price || 0),
        choices_json: choices,
        is_active: Boolean(optionForm.is_active),
        display_order: customOptions.length,
      });
      setCustomOptions((prev) => [...prev, created]);
      setOptionForm(EMPTY_OPTION);
      if (!form.is_customizable) {
        await saveProduct({ is_customizable: true }, id).catch(() => {});
        setForm((f) => ({ ...f, is_customizable: true }));
      }
      toast.success('Customization option saved.');
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  if (loading) return <LoadingState />;

  const topCategories = categories.filter((c) => !c.parent_id);
  const subcategories = categories.filter((c) => c.parent_id === form.category_id);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <Button variant="ghost" size="sm" onClick={() => navigate('/admin/products')}>
          <ArrowLeft className="w-4 h-4" /> Back to Products
        </Button>
      </div>

      <ErrorBanner message={pageError} onRetry={loadData} />

      <form onSubmit={handleSubmitProduct} className="space-y-6">
        <Card title="Core Product Details" subtitle="All fields map directly to public.products">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <FormField label="Product Name" htmlFor="p-name" required error={errors.name}>
              <Input
                id="p-name"
                value={form.name}
                onChange={(e) => {
                  const name = e.target.value;
                  setForm((f) => ({ ...f, name, slug: isEdit ? f.slug : slugify(name) }));
                }}
                disabled={!canManage}
              />
            </FormField>
            <FormField label="URL Slug" htmlFor="p-slug" required error={errors.slug}>
              <Input
                id="p-slug"
                value={form.slug}
                onChange={(e) => setForm((f) => ({ ...f, slug: slugify(e.target.value) }))}
                disabled={!canManage}
              />
            </FormField>

            <FormField label="Category" htmlFor="p-cat" required error={errors.category_id}>
              <Select
                id="p-cat"
                value={form.category_id}
                onChange={(e) => setForm((f) => ({ ...f, category_id: e.target.value, subcategory_id: '' }))}
                disabled={!canManage}
              >
                <option value="">Select Category</option>
                {topCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </FormField>

            <FormField label="Subcategory (Optional)" htmlFor="p-subcat">
              <Select
                id="p-subcat"
                value={form.subcategory_id}
                onChange={(e) => setForm((f) => ({ ...f, subcategory_id: e.target.value }))}
                disabled={!canManage || subcategories.length === 0}
              >
                <option value="">None</option>
                {subcategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </FormField>

            <FormField label="SKU" htmlFor="p-sku">
              <Input id="p-sku" value={form.sku} onChange={(e) => setForm((f) => ({ ...f, sku: e.target.value }))} disabled={!canManage} />
            </FormField>

            <FormField label="HSN Code (Optional GST Classification)" htmlFor="p-hsn">
              <Input id="p-hsn" value={form.hsn_code} onChange={(e) => setForm((f) => ({ ...f, hsn_code: e.target.value }))} disabled={!canManage} placeholder="e.g., 1905" />
            </FormField>

            <FormField label="Primary Supplier (Optional)" htmlFor="p-sup">
              <Select
                id="p-sup"
                value={form.supplier_id}
                onChange={(e) => setForm((f) => ({ ...f, supplier_id: e.target.value }))}
                disabled={!canManage}
              >
                <option value="">Not linked</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </Select>
            </FormField>
          </div>

          <div className="grid grid-cols-1 gap-4 mt-4">
            <FormField label="Short Description" htmlFor="p-short">
              <Input
                id="p-short"
                value={form.short_description}
                onChange={(e) => setForm((f) => ({ ...f, short_description: e.target.value }))}
                disabled={!canManage}
              />
            </FormField>
            <FormField label="Full Description" htmlFor="p-desc">
              <Textarea
                id="p-desc"
                rows={3}
                value={form.description}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                disabled={!canManage}
              />
            </FormField>
          </div>
        </Card>

        <Card title="Pricing, MRP, Discounts & Tax" subtitle="Stored as precise PostgreSQL NUMERIC(12,2) in INR">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <FormField label="Selling Price (₹)" htmlFor="p-price" required error={errors.selling_price}>
              <Input
                id="p-price"
                type="number"
                step="0.01"
                min="0"
                value={form.selling_price}
                onChange={(e) => setForm((f) => ({ ...f, selling_price: e.target.value }))}
                disabled={!canManage}
              />
            </FormField>
            <FormField label="Optional MRP (₹)" htmlFor="p-mrp" error={errors.mrp}>
              <Input
                id="p-mrp"
                type="number"
                step="0.01"
                min="0"
                value={form.mrp}
                onChange={(e) => setForm((f) => ({ ...f, mrp: e.target.value }))}
                disabled={!canManage}
              />
            </FormField>
            <FormField label="Tax Configuration (Optional)" htmlFor="p-tax">
              <Select
                id="p-tax"
                value={form.tax_configuration_id}
                onChange={(e) => setForm((f) => ({ ...f, tax_configuration_id: e.target.value }))}
                disabled={!canManage}
              >
                <option value="">None / Unconfigured</option>
                {taxes.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.tax_type.toUpperCase()})
                  </option>
                ))}
              </Select>
            </FormField>
          </div>

          <div className="mt-4 space-y-4">
            <Toggle
              id="p-disc-active"
              label="Enable Product Discount"
              checked={form.discount_active}
              onChange={(val) => setForm((f) => ({ ...f, discount_active: val }))}
              disabled={!canManage}
            />
            {form.discount_active && (
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <FormField label="Discount Type" htmlFor="p-disc-type" error={errors.discount_type}>
                  <Select
                    id="p-disc-type"
                    value={form.discount_type}
                    onChange={(e) => setForm((f) => ({ ...f, discount_type: e.target.value }))}
                    disabled={!canManage}
                  >
                    <option value="percentage">Percentage (%)</option>
                    <option value="fixed_amount">Fixed Amount (₹)</option>
                  </Select>
                </FormField>
                <FormField label="Discount Value" htmlFor="p-disc-val" error={errors.discount_value}>
                  <Input
                    id="p-disc-val"
                    type="number"
                    step="0.01"
                    min="0"
                    value={form.discount_value}
                    onChange={(e) => setForm((f) => ({ ...f, discount_value: e.target.value }))}
                    disabled={!canManage}
                  />
                </FormField>
                <FormField label="Start Date/Time" htmlFor="p-disc-start">
                  <Input
                    id="p-disc-start"
                    type="datetime-local"
                    value={form.discount_start_at}
                    onChange={(e) => setForm((f) => ({ ...f, discount_start_at: e.target.value }))}
                    disabled={!canManage}
                  />
                </FormField>
                <FormField label="End Date/Time" htmlFor="p-disc-end" error={errors.discount_end_at}>
                  <Input
                    id="p-disc-end"
                    type="datetime-local"
                    value={form.discount_end_at}
                    onChange={(e) => setForm((f) => ({ ...f, discount_end_at: e.target.value }))}
                    disabled={!canManage}
                  />
                </FormField>
              </div>
            )}
          </div>
        </Card>

        <Card title="Bakery Details, Flags & Disclosures" subtitle="Only enter verified ingredients, allergens, and preparation times">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
            <FormField label="Prep Lead Time (Hours)" htmlFor="p-prep">
              <Input
                id="p-prep"
                type="number"
                min="0"
                value={form.prep_time_hours}
                onChange={(e) => setForm((f) => ({ ...f, prep_time_hours: e.target.value }))}
                disabled={!canManage}
              />
            </FormField>
            <FormField label="Allergens (Verified)" htmlFor="p-allergens">
              <Input
                id="p-allergens"
                value={form.allergens}
                onChange={(e) => setForm((f) => ({ ...f, allergens: e.target.value }))}
                disabled={!canManage}
              />
            </FormField>
            <FormField label="Storage Instructions" htmlFor="p-storage">
              <Input
                id="p-storage"
                value={form.storage_instructions}
                onChange={(e) => setForm((f) => ({ ...f, storage_instructions: e.target.value }))}
                disabled={!canManage}
              />
            </FormField>
          </div>
          <FormField label="Ingredients (Verified)" htmlFor="p-ing">
            <Textarea
              id="p-ing"
              rows={2}
              value={form.ingredients}
              onChange={(e) => setForm((f) => ({ ...f, ingredients: e.target.value }))}
              disabled={!canManage}
            />
          </FormField>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 mt-4">
            <Toggle id="p-active" label="Active Product" checked={form.is_active} onChange={(v) => setForm((f) => ({ ...f, is_active: v }))} disabled={!canManage} />
            <Toggle id="p-featured" label="Featured Creation" checked={form.is_featured} onChange={(v) => setForm((f) => ({ ...f, is_featured: v }))} disabled={!canManage} />
            <Toggle id="p-bestseller" label="Bestseller" checked={form.is_bestseller} onChange={(v) => setForm((f) => ({ ...f, is_bestseller: v }))} disabled={!canManage} />
            <Toggle id="p-custom" label="Supports Customizations" checked={form.is_customizable} onChange={(v) => setForm((f) => ({ ...f, is_customizable: v }))} disabled={!canManage} />
            <Toggle id="p-eggless" label="Eggless Option Available" checked={form.supports_eggless} onChange={(v) => setForm((f) => ({ ...f, supports_eggless: v }))} disabled={!canManage} />
            <Toggle id="p-photo" label="Photo Cake Option" checked={form.supports_photo_cake} onChange={(v) => setForm((f) => ({ ...f, supports_photo_cake: v }))} disabled={!canManage} />
          </div>
        </Card>

        {canManage && (
          <div className="flex justify-end gap-3">
            <Button type="submit" loading={saving}>
              {isEdit ? 'Save Product Changes' : 'Create Product'}
            </Button>
          </div>
        )}
      </form>

      {/* Media, Variants, and Customization Sections (available once product exists) */}
      {isEdit && (
        <>
          <Card
            title="Product Images"
            subtitle="Stored in Supabase product-images bucket; metadata stored in public.product_images"
            action={canManage && <ImageUploadButton onFileSelect={handleImageUpload} loading={uploadingImg} label="Add Product Image" />}
          >
            {images.length === 0 ? (
              <p className="text-sm text-taupe">No images uploaded for this product yet.</p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {images.map((img) => (
                  <div key={img.id} className="rounded-lg bg-midnight border border-gold-border/70 p-3 space-y-2.5">
                    <img src={img.image_url} alt={img.alt_text || form.name} className="w-full h-44 object-cover rounded" />
                    <Input
                      value={img.alt_text}
                      placeholder="Descriptive alt text"
                      aria-label="Image alternative text"
                      disabled={!canManage}
                      onChange={(e) =>
                        setImages((prev) => prev.map((x) => (x.id === img.id ? { ...x, alt_text: e.target.value } : x)))
                      }
                      onBlur={() => canManage && updateProductImageMeta(img.id, { alt_text: img.alt_text })}
                    />
                    <div className="flex items-center justify-between gap-2">
                      {img.is_primary ? (
                        <StatusBadge tone="gold">Primary Image</StatusBadge>
                      ) : (
                        canManage && (
                          <Button variant="secondary" size="sm" onClick={() => handleSetPrimary(img.id)}>
                            <Star className="w-3.5 h-3.5" /> Set Primary
                          </Button>
                        )
                      )}
                      {canManage && (
                        <Button variant="ghost" size="sm" className="text-danger" onClick={() => handleDeleteImage(img)}>
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card title="Product Variants" subtitle="Configure weights, flavours, eggless variants, and variant-level SKUs">
            {variants.length > 0 && (
              <div className="overflow-x-auto mb-5">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-gold-border text-xs uppercase text-gold-light">
                      <th className="py-2 pr-3">Variant</th>
                      <th className="py-2 pr-3">SKU</th>
                      <th className="py-2 pr-3">Weight / Flavour</th>
                      <th className="py-2 pr-3">Price Adj.</th>
                      <th className="py-2 pr-3">Status</th>
                      <th className="py-2"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gold-border/40">
                    {variants.map((v) => (
                      <tr key={v.id}>
                        <td className="py-2.5 pr-3 font-medium">{v.variant_name}</td>
                        <td className="py-2.5 pr-3 text-taupe">{v.sku || '—'}</td>
                        <td className="py-2.5 pr-3 text-cream">
                          {[v.weight_label, v.flavour, v.is_eggless ? 'Eggless' : null].filter(Boolean).join(' • ') || '—'}
                        </td>
                        <td className="py-2.5 pr-3 tabular-nums">
                          {v.selling_price_override !== null
                            ? `Override ₹${v.selling_price_override}`
                            : `${Number(v.price_adjustment) >= 0 ? '+' : ''}₹${v.price_adjustment}`}
                        </td>
                        <td className="py-2.5 pr-3">
                          <StatusBadge tone={v.is_available && v.is_active ? 'success' : 'neutral'}>
                            {v.is_available && v.is_active ? 'Available' : 'Unavailable'}
                          </StatusBadge>
                        </td>
                        <td className="py-2.5 text-right">
                          {canManage && (
                            <Button
                              variant="ghost"
                              size="sm"
                              className="text-danger"
                              onClick={async () => {
                                await deleteProductVariant(v.id);
                                setVariants((prev) => prev.filter((x) => x.id !== v.id));
                              }}
                            >
                              <Trash2 className="w-4 h-4" />
                            </Button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {canManage && (
              <form onSubmit={handleAddVariant} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-3 border-t border-gold-border/50">
                <Input
                  placeholder="Variant name (e.g. 1 kg Belgian)"
                  value={variantForm.variant_name}
                  onChange={(e) => setVariantForm((f) => ({ ...f, variant_name: e.target.value }))}
                />
                <Input
                  placeholder="Variant SKU"
                  value={variantForm.sku}
                  onChange={(e) => setVariantForm((f) => ({ ...f, sku: e.target.value }))}
                />
                <Input
                  placeholder="Weight label (e.g. 0.5 kg, 1 kg)"
                  value={variantForm.weight_label}
                  onChange={(e) => setVariantForm((f) => ({ ...f, weight_label: e.target.value }))}
                />
                <Input
                  placeholder="Flavour (optional)"
                  value={variantForm.flavour}
                  onChange={(e) => setVariantForm((f) => ({ ...f, flavour: e.target.value }))}
                />
                <Input
                  type="number"
                  step="0.01"
                  placeholder="Price adjustment (₹)"
                  value={variantForm.price_adjustment}
                  onChange={(e) => setVariantForm((f) => ({ ...f, price_adjustment: e.target.value }))}
                />
                <Input
                  type="number"
                  step="0.01"
                  placeholder="Price override (optional)"
                  value={variantForm.selling_price_override}
                  onChange={(e) => setVariantForm((f) => ({ ...f, selling_price_override: e.target.value }))}
                />
                <label className="flex items-center gap-2 text-sm text-cream px-2">
                  <input
                    type="checkbox"
                    checked={variantForm.is_eggless}
                    onChange={(e) => setVariantForm((f) => ({ ...f, is_eggless: e.target.checked }))}
                    className="accent-[#C9A45C]"
                  />
                  Eggless Variant
                </label>
                <Button type="submit" variant="secondary" size="sm">
                  <Plus className="w-4 h-4" /> Add Variant
                </Button>
              </form>
            )}
          </Card>

          <Card
            title="Custom Cake & Product Options"
            subtitle="Configure cake messages, flavours, gift packaging, or photo upload fields per product"
          >
            {customOptions.length > 0 && (
              <div className="space-y-2 mb-5">
                {customOptions.map((opt) => (
                  <div
                    key={opt.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-midnight border border-gold-border/60 px-4 py-3 text-sm"
                  >
                    <div>
                      <p className="font-medium text-ivory">
                        {opt.option_label} <span className="text-xs text-taupe">({opt.field_type})</span>
                      </p>
                      <p className="text-xs text-cream">
                        Extra: ₹{opt.extra_price} • {opt.is_required ? 'Required' : 'Optional'}
                        {Array.isArray(opt.choices_json) && opt.choices_json.length > 0
                          ? ` • Choices: ${opt.choices_json.join(', ')}`
                          : ''}
                      </p>
                    </div>
                    {canManage && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-danger"
                        onClick={async () => {
                          await deleteCustomizationOption(opt.id);
                          setCustomOptions((prev) => prev.filter((x) => x.id !== opt.id));
                        }}
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            )}

            {canManage && (
              <form onSubmit={handleAddOption} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-3 border-t border-gold-border/50">
                <Input
                  placeholder="Option label (e.g. Cake Message)"
                  value={optionForm.option_label}
                  onChange={(e) => setOptionForm((f) => ({ ...f, option_label: e.target.value }))}
                />
                <Select
                  value={optionForm.field_type}
                  onChange={(e) => setOptionForm((f) => ({ ...f, field_type: e.target.value }))}
                >
                  <option value="select">Select Choice</option>
                  <option value="text">Text Input (Message)</option>
                  <option value="boolean">Yes / No Toggle</option>
                  <option value="image_upload">Photo Upload</option>
                </Select>
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  placeholder="Extra price (₹)"
                  value={optionForm.extra_price}
                  onChange={(e) => setOptionForm((f) => ({ ...f, extra_price: e.target.value }))}
                />
                <Input
                  placeholder="Choices (comma-separated for select)"
                  value={optionForm.choices_text}
                  onChange={(e) => setOptionForm((f) => ({ ...f, choices_text: e.target.value }))}
                />
                <label className="flex items-center gap-2 text-sm text-cream px-2">
                  <input
                    type="checkbox"
                    checked={optionForm.is_required}
                    onChange={(e) => setOptionForm((f) => ({ ...f, is_required: e.target.checked }))}
                    className="accent-[#C9A45C]"
                  />
                  Required Option
                </label>
                <Button type="submit" variant="secondary" size="sm">
                  <Plus className="w-4 h-4" /> Add Custom Option
                </Button>
              </form>
            )}
          </Card>
        </>
      )}
    </div>
  );
}

function prodBool(v) {
  return Boolean(v);
}
