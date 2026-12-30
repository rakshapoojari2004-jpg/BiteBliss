export function formatCurrency(amount, symbol = '₹') {
  if (amount === null || amount === undefined || amount === '') return '—';
  const num = Number(amount);
  if (Number.isNaN(num)) return '—';
  return `${symbol}${num.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatDate(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDateTime(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function slugify(text) {
  return String(text || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function getTodayLocalDateString(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function toDateTimeLocalValue(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${year}-${month}-${day}T${hours}:${minutes}`;
}

export function isMissingDatabaseObjectError(err) {
  if (!err) return false;
  const code = String(err.code || '');
  const msg = String(err.message || '');
  return (
    code === '42P01' ||
    code === '42883' ||
    code === '42703' ||
    code === 'PGRST200' ||
    code === 'PGRST202' ||
    code === 'PGRST204' ||
    code === 'PGRST205' ||
    msg.includes('Could not find the table') ||
    msg.includes('Could not find the function') ||
    msg.includes('Could not find a relationship') ||
    msg.includes('Could not find the') ||
    msg.includes('does not exist')
  );
}

export function getErrorMessage(err, fallback = 'An unexpected error occurred.') {
  if (!err) return fallback;
  if (typeof err === 'string') return err;

  if (isMissingDatabaseObjectError(err)) {
    return (
      err.friendlyMessage ||
      'A required database feature is not initialized in Supabase yet. Execute the pending Phase 2 / Phase 3 SQL migration scripts in Supabase Dashboard → SQL Editor.'
    );
  }

  const code = String(err.code || '');
  const msg = String(err.message || err.error_description || '');

  if (code === '42501' || msg.toLowerCase().includes('row-level security')) {
    return 'You do not have permission for this action, or public storefront database policies have not been applied yet.';
  }
  if (code === '23505') {
    return 'A record with this value already exists.';
  }

  return msg || fallback;
}

export async function extractEdgeFunctionError(err, fallback = 'Edge Function request failed.') {
  if (!err) return fallback;
  let extracted = '';

  const ctx = err.context;
  if (ctx) {
    try {
      const reader = typeof ctx.clone === 'function' ? ctx.clone() : ctx;
      if (typeof reader.json === 'function') {
        const body = await reader.json();
        extracted = String(body?.error || body?.message || '').trim();
      } else if (typeof reader.text === 'function') {
        extracted = String(await reader.text()).trim();
      }
    } catch {
      if (typeof ctx.clone === 'function') {
        try {
          extracted = String(await ctx.clone().text()).trim();
        } catch {
          // ignore body parse failure
        }
      }
    }
  }

  const rawMsg = extracted || String(err.message || '').trim() || fallback;

  if (
    isMissingDatabaseObjectError({ message: rawMsg }) ||
    rawMsg.includes('place_customer_order') ||
    rawMsg.includes('public.payments')
  ) {
    return `Database migrations are pending in Supabase. Execute database_phase2_migration.sql, database_phase3_migration.sql, and database_phase4_migration.sql in Supabase SQL Editor. (${rawMsg})`;
  }

  return rawMsg;
}
