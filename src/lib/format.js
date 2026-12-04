// Dates are stored as "YYYY-MM-DD". Parsing that with new Date() treats it as UTC
// midnight, which shows the *previous* day in US time zones — so parse as local.
export function formatDate(ymd) {
  if (!ymd) return '—';
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}
