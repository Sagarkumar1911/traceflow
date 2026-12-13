// Display helpers. Dates use DD-MM-YYYY.

const pad = (n) => String(n).padStart(2, '0');

export function formatDate(value) {
  if (!value) return '—';
  const d = new Date(value);
  return `${pad(d.getDate())}-${pad(d.getMonth() + 1)}-${d.getFullYear()}`;
}

export function formatDateTime(value) {
  if (!value) return '—';
  const d = new Date(value);
  return `${formatDate(d)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function formatQty(value, unit) {
  if (value === null || value === undefined) return '—';
  const text = Number(value).toLocaleString('en-IN', { maximumFractionDigits: 6 });
  return unit ? `${text} ${unit}` : text;
}

export const TYPE_LABELS = { raw: 'Raw', semi: 'Semi-finished', finished: 'Finished' };

export const PREVIOUS_STAGE = { semi: 'raw', finished: 'semi' };

export function itemLabel(item) {
  return item ? `${item.code} · ${item.name}` : '—';
}
