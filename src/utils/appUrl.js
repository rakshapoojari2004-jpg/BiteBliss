/**
 * Resolves the canonical public application base URL from VITE_APP_URL,
 * falling back to window.location.origin during local development.
 */
export function getAppOrigin() {
  const configured = String(import.meta.env?.VITE_APP_URL || '').trim().replace(/\/+$/, '');
  if (configured) {
    return configured;
  }
  if (typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin.replace(/\/+$/, '');
  }
  return '';
}

export function buildAppUrl(path = '/') {
  const cleanPath = String(path || '/').startsWith('/') ? String(path || '/') : `/${path}`;
  const origin = getAppOrigin();
  return origin ? `${origin}${cleanPath}` : cleanPath;
}
