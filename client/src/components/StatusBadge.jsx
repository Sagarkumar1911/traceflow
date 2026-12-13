import { TYPE_LABELS } from '../utils/format';

const STATUS_STYLES = {
  active: 'bg-emerald-100 text-emerald-800',
  consumed: 'bg-slate-200 text-slate-700',
  blocked: 'bg-red-100 text-red-800',
};

const TYPE_STYLES = {
  raw: 'bg-amber-100 text-amber-800',
  semi: 'bg-sky-100 text-sky-800',
  finished: 'bg-violet-100 text-violet-800',
};

const base = 'inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium';

export function StatusBadge({ status }) {
  return <span className={`${base} ${STATUS_STYLES[status] || ''}`}>{status}</span>;
}

export function TypeBadge({ type }) {
  return <span className={`${base} ${TYPE_STYLES[type] || ''}`}>{TYPE_LABELS[type] || type}</span>;
}
