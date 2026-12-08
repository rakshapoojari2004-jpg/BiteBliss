import { useRef } from 'react';
import { Upload } from 'lucide-react';
import { Button } from '../common/UI';

const baseInputClass =
  'w-full rounded-[5px] bg-midnight border border-gold-border px-3.5 py-2.5 text-sm text-ivory placeholder:text-taupe focus:border-gold focus:outline-none disabled:opacity-50';

export function FormField({ label, htmlFor, required = false, hint, error, children }) {
  return (
    <div className="space-y-1.5">
      {label && (
        <label htmlFor={htmlFor} className="block text-xs font-medium uppercase tracking-wider text-cream">
          {label}
          {required && <span className="text-gold ml-1" aria-hidden="true">*</span>}
        </label>
      )}
      {children}
      {hint && !error && <p className="text-xs text-taupe">{hint}</p>}
      {error && (
        <p className="text-xs text-danger" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

export function Input({ className = '', ...props }) {
  return <input className={`${baseInputClass} ${className}`} {...props} />;
}

export function Select({ children, className = '', ...props }) {
  return (
    <select className={`${baseInputClass} ${className}`} {...props}>
      {children}
    </select>
  );
}

export function Textarea({ rows = 3, className = '', ...props }) {
  return <textarea rows={rows} className={`${baseInputClass} ${className}`} {...props} />;
}

export function Toggle({ id, label, description, checked, onChange, disabled = false }) {
  return (
    <label
      htmlFor={id}
      className="flex items-start justify-between gap-4 rounded-lg border border-gold-border/70 bg-midnight/70 p-3.5 cursor-pointer"
    >
      <div>
        <span className="block text-sm font-medium text-ivory">{label}</span>
        {description && <span className="block text-xs text-taupe mt-0.5">{description}</span>}
      </div>
      <input
        id={id}
        type="checkbox"
        checked={Boolean(checked)}
        onChange={(e) => onChange(e.target.checked)}
        disabled={disabled}
        className="mt-0.5 h-4 w-4 accent-[#C9A45C] rounded border-gold-border bg-midnight"
      />
    </label>
  );
}

export function ImageUploadButton({ onFileSelect, loading = false, label = 'Upload Image', accept = 'image/jpeg,image/png,image/webp,image/avif' }) {
  const ref = useRef(null);

  return (
    <>
      <input
        ref={ref}
        type="file"
        accept={accept}
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onFileSelect(file);
          e.target.value = '';
        }}
      />
      <Button
        variant="secondary"
        size="sm"
        loading={loading}
        onClick={() => ref.current?.click()}
      >
        <Upload className="w-4 h-4" aria-hidden="true" />
        {label}
      </Button>
    </>
  );
}
