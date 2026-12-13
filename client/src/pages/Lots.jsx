import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { itemsApi, lotsApi } from '../api/resources';
import { useAsync } from '../hooks/useAsync';
import PageHeader from '../components/PageHeader';
import DataTable from '../components/DataTable';
import { AsyncContent, EmptyState } from '../components/States';
import { StatusBadge, TypeBadge } from '../components/StatusBadge';
import { TYPE_LABELS, formatDateTime, formatQty } from '../utils/format';

const PAGE_SIZE = 20;

export default function Lots() {
  // Filters live in the URL, so a filtered list can be bookmarked or linked to.
  const [params, setParams] = useSearchParams();
  const filters = {
    type: params.get('type') || '',
    status: params.get('status') || '',
    item: params.get('item') || '',
    search: params.get('search') || '',
    page: Number(params.get('page')) || 1,
  };
  const [searchText, setSearchText] = useState(filters.search);

  const items = useAsync(() => itemsApi.list(), []);
  const lots = useAsync(() => {
    const query = { page: filters.page, limit: PAGE_SIZE };
    for (const key of ['type', 'status', 'item', 'search'])
      if (filters[key]) query[key] = filters[key];
    return lotsApi.list(query);
  }, [filters.type, filters.status, filters.item, filters.search, filters.page]);

  function setFilter(key, value) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key !== 'page') next.delete('page'); // new filter → back to page 1
    setParams(next);
  }

  return (
    <>
      <PageHeader
        title="Lots"
        subtitle="Every raw lot, semi-finished batch and finished product."
      />

      <div className="card mb-4 grid gap-3 sm:grid-cols-5">
        <form
          className="sm:col-span-2"
          onSubmit={(e) => {
            e.preventDefault();
            setFilter('search', searchText.trim());
          }}
        >
          <label className="label" htmlFor="search">
            Search lot code or supplier
          </label>
          <div className="flex gap-2">
            <input
              id="search"
              className="input"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="e.g. RAW-2026"
            />
            <button type="submit" className="btn-secondary">
              Search
            </button>
          </div>
        </form>
        <div>
          <label className="label" htmlFor="type">
            Type
          </label>
          <select
            id="type"
            className="input"
            value={filters.type}
            onChange={(e) => setFilter('type', e.target.value)}
          >
            <option value="">All types</option>
            {Object.entries(TYPE_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="status">
            Status
          </label>
          <select
            id="status"
            className="input"
            value={filters.status}
            onChange={(e) => setFilter('status', e.target.value)}
          >
            <option value="">All statuses</option>
            <option value="active">Active</option>
            <option value="blocked">Blocked</option>
            <option value="consumed">Consumed</option>
          </select>
        </div>
        <div>
          <label className="label" htmlFor="item">
            Item
          </label>
          <select
            id="item"
            className="input"
            value={filters.item}
            onChange={(e) => setFilter('item', e.target.value)}
          >
            <option value="">All items</option>
            {(items.data || []).map((i) => (
              <option key={i._id} value={i._id}>
                {i.code}
              </option>
            ))}
          </select>
        </div>
      </div>

      <AsyncContent
        loading={lots.loading}
        error={lots.error}
        data={lots.data}
        onRetry={lots.reload}
        isEmpty={(page) => page.total === 0}
        empty={<EmptyState title="No lots match these filters" />}
      >
        {(page) => (
          <>
            <DataTable
              rows={page.lots}
              columns={[
                {
                  header: 'Lot code',
                  render: (l) => (
                    <Link to={`/lots/${l.lotCode}`} className="link font-mono">
                      {l.lotCode}
                    </Link>
                  ),
                },
                { header: 'Item', render: (l) => `${l.item.code} · ${l.item.name}` },
                { header: 'Type', render: (l) => <TypeBadge type={l.type} /> },
                {
                  header: 'Remaining',
                  className: 'text-right tabular-nums',
                  render: (l) =>
                    `${formatQty(l.remainingQty)} / ${formatQty(l.quantity, l.item.unit)}`,
                },
                { header: 'Status', render: (l) => <StatusBadge status={l.status} /> },
                { header: 'Supplier', render: (l) => l.supplier || '—' },
                { header: 'Created', render: (l) => formatDateTime(l.createdAt) },
              ]}
            />
            <div className="mt-4 flex items-center justify-between text-sm text-slate-600">
              <span>
                {page.total} lot{page.total === 1 ? '' : 's'} · page {page.page} of{' '}
                {page.totalPages}
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  className="btn-secondary btn-sm"
                  disabled={page.page <= 1 || lots.loading}
                  onClick={() => setFilter('page', String(page.page - 1))}
                >
                  Previous
                </button>
                <button
                  type="button"
                  className="btn-secondary btn-sm"
                  disabled={page.page >= page.totalPages || lots.loading}
                  onClick={() => setFilter('page', String(page.page + 1))}
                >
                  Next
                </button>
              </div>
            </div>
          </>
        )}
      </AsyncContent>
    </>
  );
}
