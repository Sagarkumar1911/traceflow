import { reportsApi } from '../api/resources';
import { useAsync } from '../hooks/useAsync';
import PageHeader from '../components/PageHeader';
import DataTable from '../components/DataTable';
import { AsyncContent, EmptyState } from '../components/States';
import { TypeBadge } from '../components/StatusBadge';
import { formatDateTime, formatQty } from '../utils/format';

export default function Reconciliation() {
  const { data, loading, error, reload } = useAsync(() => reportsApi.reconciliation(), []);

  return (
    <>
      <PageHeader
        title="Stock reconciliation"
        subtitle="For every item: stock on the lots must equal (received + produced − consumed) from the movement log."
        actions={
          <button type="button" className="btn-primary" onClick={reload} disabled={loading}>
            Run check again
          </button>
        }
      />
      <AsyncContent
        loading={loading}
        error={error}
        data={data}
        onRetry={reload}
        isEmpty={(result) => result.items.length === 0}
        empty={<EmptyState title="No items to check yet" />}
      >
        {(result) => (
          <div className="space-y-4">
            <div
              className={`rounded-lg border p-4 ${
                result.pass
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : 'border-red-200 bg-red-50 text-red-900'
              }`}
              role="status"
            >
              <p className="text-lg font-semibold">
                {result.pass
                  ? 'PASS: stock is consistent'
                  : 'FAIL: stock does not match the movement log'}
              </p>
              <p className="text-sm">Checked {formatDateTime(result.checkedAt)}</p>
            </div>
            <DataTable
              rowKey={(r) => r.item.id}
              rows={result.items}
              columns={[
                { header: 'Item', render: (r) => `${r.item.code} · ${r.item.name}` },
                { header: 'Type', render: (r) => <TypeBadge type={r.item.type} /> },
                {
                  header: 'Received',
                  className: 'text-right tabular-nums',
                  render: (r) => formatQty(r.received),
                },
                {
                  header: 'Produced',
                  className: 'text-right tabular-nums',
                  render: (r) => formatQty(r.produced),
                },
                {
                  header: 'Consumed',
                  className: 'text-right tabular-nums',
                  render: (r) => formatQty(r.consumed),
                },
                {
                  header: 'Expected',
                  className: 'text-right tabular-nums',
                  render: (r) => formatQty(r.expected, r.item.unit),
                },
                {
                  header: 'On lots',
                  className: 'text-right tabular-nums',
                  render: (r) => formatQty(r.actual, r.item.unit),
                },
                {
                  header: 'Result',
                  render: (r) =>
                    r.pass ? (
                      <span className="font-medium text-emerald-700">Pass</span>
                    ) : (
                      <span className="font-medium text-red-700">
                        Off by {formatQty(r.difference)}
                      </span>
                    ),
                },
              ]}
            />
          </div>
        )}
      </AsyncContent>
    </>
  );
}
