import { AlertTriangle, Inbox, Loader2, X } from 'lucide-react';

export function Button({
  children,
  variant = 'primary',
  size = 'md',
  type = 'button',
  loading = false,
  disabled = false,
  className = '',
  ...props
}) {
  const base =
    'inline-flex items-center justify-center gap-2 rounded-[5px] font-medium transition-colors duration-150 disabled:opacity-50 disabled:cursor-not-allowed';
  const variants = {
    primary: 'bg-gold text-midnight hover:bg-gold-light active:bg-gold-antique',
    secondary: 'bg-charcoal text-ivory border border-gold-border hover:border-gold hover:text-gold-light',
    danger: 'bg-danger/15 text-danger border border-danger/40 hover:bg-danger/25',
    ghost: 'bg-transparent text-cream hover:text-gold-light hover:bg-raised',
  };
  const sizes = {
    sm: 'h-9 px-3 text-xs',
    md: 'h-11 px-5 text-sm',
    lg: 'h-12 px-6 text-sm',
  };

  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`${base} ${variants[variant] || variants.primary} ${sizes[size] || sizes.md} ${className}`}
      {...props}
    >
      {loading && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
      {children}
    </button>
  );
}

export function StatusBadge({ children, tone = 'neutral' }) {
  const tones = {
    gold: 'bg-gold/15 text-gold-light border-gold/40',
    success: 'bg-success/15 text-success border-success/40',
    danger: 'bg-danger/15 text-danger border-danger/40',
    warning: 'bg-warning/15 text-warning border-warning/40',
    neutral: 'bg-surface text-cream border-gold-border',
  };
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${tones[tone] || tones.neutral}`}
    >
      {children}
    </span>
  );
}

export function Card({ title, subtitle, action, children, className = '' }) {
  return (
    <section className={`rounded-xl bg-charcoal border border-gold-border/80 shadow-panel ${className}`}>
      {(title || action) && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-gold-border/60">
          <div>
            {title && <h2 className="font-serif text-xl font-semibold text-ivory">{title}</h2>}
            {subtitle && <p className="text-xs text-taupe mt-0.5">{subtitle}</p>}
          </div>
          {action}
        </div>
      )}
      <div className="p-5">{children}</div>
    </section>
  );
}

export function LoadingState({ message = 'Loading records...' }) {
  return (
    <div className="flex flex-col items-center justify-center py-14 text-cream gap-3" role="status">
      <Loader2 className="w-7 h-7 animate-spin text-gold" aria-hidden="true" />
      <p className="text-sm">{message}</p>
    </div>
  );
}

export function EmptyState({ title = 'No records found', description, action }) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-12 px-4 rounded-xl border border-dashed border-gold-border bg-charcoal/50">
      <Inbox className="w-9 h-9 text-gold-antique mb-3" aria-hidden="true" />
      <h3 className="font-serif text-xl text-ivory">{title}</h3>
      {description && <p className="text-sm text-cream mt-1 max-w-md">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorBanner({ message, onRetry }) {
  if (!message) return null;
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-danger/10 border border-danger/40 px-4 py-3 text-sm text-ivory"
    >
      <div className="flex items-center gap-2.5">
        <AlertTriangle className="w-4 h-4 text-danger shrink-0" aria-hidden="true" />
        <span>{message}</span>
      </div>
      {onRetry && (
        <Button variant="secondary" size="sm" onClick={onRetry}>
          Retry
        </Button>
      )}
    </div>
  );
}

export function Modal({ open, title, onClose, children, maxWidth = 'max-w-2xl' }) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className={`w-full ${maxWidth} rounded-xl bg-raised border border-gold-border shadow-panel my-8`}>
        <div className="flex items-center justify-between px-5 py-4 border-b border-gold-border/70">
          <h3 className="font-serif text-2xl text-ivory">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded text-taupe hover:text-ivory hover:bg-surface"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-5 max-h-[80vh] overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}

export function ConfirmDialog({ dialog }) {
  if (!dialog) return null;
  return (
    <Modal open={Boolean(dialog)} title={dialog.title} onClose={dialog.onCancel} maxWidth="max-w-md">
      <p className="text-sm text-cream leading-relaxed">{dialog.message}</p>
      <div className="flex items-center justify-end gap-3 mt-6">
        <Button variant="secondary" size="sm" onClick={dialog.onCancel}>
          Cancel
        </Button>
        <Button variant={dialog.danger ? 'danger' : 'primary'} size="sm" onClick={dialog.onConfirm}>
          {dialog.confirmLabel}
        </Button>
      </div>
    </Modal>
  );
}
