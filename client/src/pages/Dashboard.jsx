import { Link } from 'react-router-dom';
import { reportsApi } from '../api/resources';
import { useAsync } from '../hooks/useAsync';
import PageHeader from '../components/PageHeader';
import DataTable from '../components/DataTable';
import { AsyncContent, EmptyState } from '../components/States';
import { TypeBadge } from '../components/StatusBadge';
import { formatDateTime, formatQty } from '../utils/format';

const STATUS_CARDS = [
  { key: 'active', label: 'Active lots', className: 'text-emerald-700' },
  { key: 'blocked', label: 'Blocked lots', className: 'text-red-700' },
  { key: 'consumed', label: 'Consumed lots', className: 'text-slate-600' },
];

const ACTION_TEXT = {
  received: 'received',
  produced: 'produced',
  consumed: 'used',
  blocked: 'blocked',
  unblocked: 'unblocked',
};

function StockTable({ stock }) {
  if (stock.length === 0) {
    return <EmptyState title="No items yet">An admin can add items on the Items page.</EmptyState>;
  }
  const max = Math.max(...stock.map((s) => s.availableQty), 1);
  return (
    <DataTable
      rowKey={(row) => row.item.id}
      rows={stock}
      columns={[
        {
          header: 'Item',
          render: (r) => (
            <span>
              <span className="font-medium">{r.item.code}</span>{' '}
              <span className="text-slate-500">{r.item.name}</span>
            </span>
          ),
        },
        { header: 'Type', render: (r) => <TypeBadge type={r.item.type} /> },
        {
          header: 'Available',
          className: 'w-1/3',
          render: (r) => (
            <div className="flex items-center gap-3">
              <div className="h-2 flex-1 rounded bg-slate-100">
                <div
                  className="h-2 rounded bg-indigo-500"
                  style={{ width: `${(r.availableQty / max) * 100}%` }}
                />
              </div>
              <span className="w-28 text-right tabular-nums">
                {formatQty(r.availableQty, r.item.unit)}
              </span>
            </div>
          ),
        },
        { header: 'Active lots', className: 'text-right', render: (r) => r.activeLots },
        {
          header: 'Blocked',
          className: 'text-right',
          render: (r) =>
            r.blockedQty > 0 ? (
              <span className="text-red-700">{formatQty(r.blockedQty, r.item.unit)}</span>
            ) : (
              '—'
            ),
        },
      ]}
    />
  );
}

function RecentMovements({ movements }) {
  if (movements.length === 0) {
    return <EmptyState title="No activity yet">Receive a raw lot to get started.</EmptyState>;
  }
  return (
    <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white text-sm">
      {movements.map((m) => (
        <li key={m._id} className="flex flex-wrap items-center gap-x-2 px-4 py-2.5">
          <span className="font-medium">{m.performedBy?.name}</span>
          <span className="text-slate-500">{ACTION_TEXT[m.action]}</span>
          <span className="tabular-nums">{formatQty(m.qty, m.item?.unit)}</span>
          <span className="text-slate-500">of</span>
          <Link to={`/lots/${m.lot?.lotCode}`} className="link font-mono">
            {m.lot?.lotCode}
          </Link>
          {m.relatedLot && (
            <>
              <span className="text-slate-500">→</span>
              <Link to={`/lots/${m.relatedLot.lotCode}`} className="link font-mono">
                {m.relatedLot.lotCode}
              </Link>
            </>
          )}
          <span className="ml-auto text-xs text-slate-400">{formatDateTime(m.createdAt)}</span>
        </li>
      ))}
    </ul>
  );
}

export default function Dashboard() {
  const { data, loading, error, reload } = useAsync(() => reportsApi.dashboard(), []);

  return (
    <>
      <PageHeader
        title="Dashboard"
        subtitle="Stock on hand, lot status and the latest activity."
        actions={
          <button type="button" className="btn-secondary" onClick={reload} disabled={loading}>
            Refresh
          </button>
        }
      />
      <AsyncContent loading={loading} error={error} data={data} onRetry={reload}>
        {(summary) => (
          <div className="space-y-8">
            <div className="grid gap-4 sm:grid-cols-3">
              {STATUS_CARDS.map((card) => (
                <Link
                  key={card.key}
                  to={`/lots?status=${card.key}`}
                  className="card hover:border-indigo-300"
                >
                  <p className="text-sm text-slate-500">{card.label}</p>
                  <p className={`mt-1 text-3xl font-semibold ${card.className}`}>
                    {summary.lots.byStatus[card.key]}
                  </p>
                </Link>
              ))}
            </div>
            <section>
              <h2 className="mb-3 text-lg font-semibold text-slate-800">Stock by item</h2>
              <StockTable stock={summary.stock} />
            </section>
            <section>
              <h2 className="mb-3 text-lg font-semibold text-slate-800">Latest movements</h2>
              <RecentMovements movements={summary.recentMovements} />
            </section>
          </div>
        )}
      </AsyncContent>
    </>
  );
}
