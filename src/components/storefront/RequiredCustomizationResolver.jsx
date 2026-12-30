import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useToast } from '../../context/ToastContext';
import { formatCurrency, getErrorMessage } from '../../utils/formatters';

export function getMissingRequiredCustomizations(item) {
  const options = (item?.product?.product_customization_options || []).filter(
    (o) => o.is_active !== false && o.is_required
  );
  if (options.length === 0) return [];
  const current = Array.isArray(item?.customizations) ? item.customizations : [];
  return options.filter((opt) => {
    const entry = current.find((c) => c.option_key === opt.option_key);
    if (!entry) return true;
    if (opt.field_type === 'boolean') return String(entry.value) !== 'true';
    return String(entry.value ?? '').trim() === '';
  });
}

export function RequiredCustomizationResolver({ item, onUpdateCustomizations, symbol = '₹' }) {
  const toast = useToast();
  const [savingKey, setSavingKey] = useState('');

  const missingOptions = getMissingRequiredCustomizations(item);
  if (!onUpdateCustomizations || missingOptions.length === 0) return null;

  const currentList = Array.isArray(item?.customizations) ? item.customizations : [];

  const applyOptionValue = async (opt, value) => {
    const cleanVal = String(value ?? '').trim();
    if (!cleanVal) return;
    setSavingKey(opt.option_key);
    try {
      const next = [
        ...currentList.filter((c) => c.option_key !== opt.option_key),
        {
          option_key: opt.option_key,
          option_label: opt.option_label,
          value: cleanVal,
        },
      ];
      await onUpdateCustomizations(item.id, next);
      toast.success(`Updated "${opt.option_label}" for ${item.name}.`);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Unable to update option.'));
    } finally {
      setSavingKey('');
    }
  };

  return (
    <div className="mt-2 rounded-lg bg-warning/10 border border-warning/40 p-2.5 space-y-2 text-xs">
      <p className="font-medium text-warning">
        Required option missing for {item.name}:
      </p>
      {missingOptions.map((opt) => {
        const currentVal = currentList.find((c) => c.option_key === opt.option_key)?.value || '';
        const isSaving = savingKey === opt.option_key;

        if (opt.field_type === 'select') {
          return (
            <div key={opt.option_key} className="space-y-1">
              <label htmlFor={`req-${item.id}-${opt.option_key}`} className="block text-ivory font-medium">
                {opt.option_label}
                {Number(opt.extra_price) > 0 && (
                  <span className="text-gold-light ml-1.5">(+{formatCurrency(opt.extra_price, symbol)})</span>
                )}
              </label>
              <select
                id={`req-${item.id}-${opt.option_key}`}
                value={currentVal}
                disabled={isSaving}
                onChange={(e) => applyOptionValue(opt, e.target.value)}
                className="w-full h-9 rounded bg-midnight border border-gold-border px-2.5 text-xs text-ivory"
              >
                <option value="">Select {opt.option_label}...</option>
                {(opt.choices_json || []).map((choice) => (
                  <option key={choice} value={choice}>
                    {choice}
                  </option>
                ))}
              </select>
            </div>
          );
        }

        if (opt.field_type === 'text') {
          return (
            <div key={opt.option_key} className="space-y-1">
              <label htmlFor={`req-${item.id}-${opt.option_key}`} className="block text-ivory font-medium">
                {opt.option_label}
              </label>
              <div className="flex gap-1.5">
                <input
                  id={`req-${item.id}-${opt.option_key}`}
                  type="text"
                  maxLength={opt.max_length || 80}
                  defaultValue={currentVal}
                  placeholder={`Enter ${opt.option_label.toLowerCase()}...`}
                  onBlur={(e) => {
                    if (e.target.value.trim()) applyOptionValue(opt, e.target.value);
                  }}
                  className="flex-1 h-9 rounded bg-midnight border border-gold-border px-2.5 text-xs text-ivory placeholder:text-taupe"
                />
              </div>
            </div>
          );
        }

        if (opt.field_type === 'boolean') {
          return (
            <label key={opt.option_key} className="flex items-center gap-2 text-ivory cursor-pointer">
              <input
                type="checkbox"
                checked={currentVal === 'true'}
                disabled={isSaving}
                onChange={(e) => {
                  if (e.target.checked) applyOptionValue(opt, 'true');
                }}
                className="accent-[#C9A45C]"
              />
              <span>Confirm {opt.option_label}</span>
            </label>
          );
        }

        return (
          <div key={opt.option_key} className="flex items-center justify-between gap-2">
            <span className="text-ivory">{opt.option_label}</span>
            {item.slug && (
              <Link to={`/product/${item.slug}`} className="text-gold-light font-semibold underline shrink-0">
                Select on Product Page →
              </Link>
            )}
          </div>
        );
      })}
    </div>
  );
}
