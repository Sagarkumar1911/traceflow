import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { lotsApi, traceApi } from '../api/resources';
import { errorMessage } from '../api/client';
import { useAsync } from '../hooks/useAsync';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import PageHeader from '../components/PageHeader';
import DataTable from '../components/DataTable';
import QRDisplay from '../components/QRDisplay';
import TraceTree from '../components/TraceTree';
import { AsyncContent, EmptyState } from '../components/States';
import { StatusBadge, TypeBadge } from '../components/StatusBadge';
import { formatDateTime, formatQty, itemLabel } from '../utils/format';

function Info({ label, children }) {
  return (
    <div>
      <dt className="text-xs tracking-wide text-slate-500 uppercase">{label}</dt>
      <dd className="mt-0.5 text-slate-900">{children}</dd>
    </div>
  );
}

function TraceSection({ lotCode }) {
  const [direction, setDirection] = useState('backward');
  const trace = useAsync(
    () => (direction === 'backward' ? traceApi.backward(lotCode) : traceApi.forward(lotCode)),
    [lotCode, direction],
  );

  const tabClass = (value) => (value === direction ? 'btn-primary btn-sm' : 'btn-secondary btn-sm');

  return (
    <section className="card">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold text-slate-800">Trace</h2>
        <div className="flex gap-2">
          <button
            type="button"
            className={tabClass('backward')}
            onClick={() => setDirection('backward')}
          >
            Backward: what went into it
          </button>
          <button
            type="button"
            className={tabClass('forward')}
            onClick={() => setDirection('forward')}
          >
            Forward: what was made from it
          </button>
        </div>
      </div>
      <AsyncContent
        loading={trace.loading}
        error={trace.error}
        data={trace.data}
        onRetry={trace.reload}
      >
        {(result) =>
          result.root.children.length === 0 ? (
            <EmptyState
              title={
                direction === 'backward'
                  ? 'This lot was received, not produced: nothing went into it.'
                  : 'Nothing has been made from this lot yet.'
              }
            />
          ) : (
            <TraceTree root={result.root} direction={direction} />
          )
        }
      </AsyncContent>
    </section>
  );
}

/** Admin control to block or unblock. Before blocking, shows what is downstream. */
function BlockControl({ lot, onChanged }) {
  const toast = useToast();
  const [confirming, setConfirming] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const affected = useAsync(
    () => (confirming ? traceApi.forward(lot.lotCode) : Promise.resolve(null)),
    [confirming, lot.lotCode],
  );

  async function run(action) {
    setBusy(true);
    try {
      if (action === 'block') {
        const result = await lotsApi.block(lot._id, reason || undefined);
        const count = result.affected.length;
        toast.success(
          `${lot.lotCode} blocked.${count ? ` ${count} downstream lot${count === 1 ? '' : 's'} may be affected.` : ''}`,
        );
      } else {
        await lotsApi.unblock(lot._id, reason || undefined);
        toast.success(`${lot.lotCode} unblocked and usable again`);
      }
      setConfirming(false);
      setReason('');
      onChanged();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  if (lot.status === 'consumed') return null;

  if (lot.status === 'blocked') {
    return (
      <div className="flex flex-wrap gap-2">
        <input
          className="input w-56"
          placeholder="Reason (optional)"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          aria-label="Reason for unblocking"
        />
        <button
          type="button"
          className="btn-secondary"
          onClick={() => run('unblock')}
          disabled={busy}
        >
          Unblock lot
        </button>
      </div>
    );
  }

  if (!confirming) {
    return (
      <button type="button" className="btn-danger" onClick={() => setConfirming(true)}>
        Block lot
      </button>
    );
  }

  const downstream = affected.data?.affected || [];
  return (
    <div className="w-full space-y-3 rounded-md border border-red-200 bg-red-50 p-4 text-sm">
      <p className="font-medium text-red-800">
        Blocking stops {lot.lotCode} from being used in production.
      </p>
      {affected.loading && <p className="text-red-700">Checking downstream lots…</p>}
      {!affected.loading && downstream.length > 0 && (
        <div>
          <p className="text-red-800">
            {downstream.length} lot{downstream.length === 1 ? ' was' : 's were'} already made from
            it and may also need checking:
          </p>
          <ul className="mt-1 flex flex-wrap gap-2">
            {downstream.map((l) => (
              <li key={l.id}>
                <Link to={`/lots/${l.lotCode}`} className="link font-mono">
                  {l.lotCode}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
      <input
        className="input"
        placeholder="Reason, e.g. failed quality check"
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        aria-label="Reason for blocking"
      />
      <div className="flex gap-2">
        <button type="button" className="btn-danger" onClick={() => run('block')} disabled={busy}>
          Confirm block
        </button>
        <button type="button" className="btn-secondary" onClick={() => setConfirming(false)}>
          Cancel
        </button>
      </div>
    </div>
  );
}

const ACTION_STYLES = {
  received: 'text-emerald-700',
  produced: 'text-emerald-700',
  consumed: 'text-slate-700',
  blocked: 'text-red-700',
  unblocked: 'text-sky-700',
};

export default function LotDetail() {
  const { lotCode } = useParams();
  const { isAdmin } = useAuth();
  const { data, loading, error, reload } = useAsync(() => lotsApi.getByCode(lotCode), [lotCode]);

  return (
    <>
      <PageHeader title={`Lot ${lotCode.toUpperCase()}`} />
      <AsyncContent loading={loading} error={error} data={data} onRetry={reload}>
        {({ lot, movements }) => (
          <div className="space-y-6">
            <section className="card flex flex-col gap-6 md:flex-row">
              <QRDisplay
                lotId={lot._id}
                caption={`${itemLabel(lot.item)} · ${formatQty(lot.quantity, lot.item.unit)}`}
              />
              <div className="flex-1 space-y-5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xl font-semibold">{itemLabel(lot.item)}</span>
                  <TypeBadge type={lot.type} />
                  <StatusBadge status={lot.status} />
                </div>
                <dl className="grid gap-4 sm:grid-cols-3">
                  <Info label="Quantity">{formatQty(lot.quantity, lot.item.unit)}</Info>
                  <Info label="Remaining">{formatQty(lot.remainingQty, lot.item.unit)}</Info>
                  <Info label="Created">{formatDateTime(lot.createdAt)}</Info>
                  <Info label="Created by">{lot.createdBy?.name || '—'}</Info>
                  {lot.supplier && <Info label="Supplier">{lot.supplier}</Info>}
                  {lot.parents.length > 0 && (
                    <Info label="Made from">
                      <span className="flex flex-wrap gap-x-3">
                        {lot.parents.map((p) => (
                          <Link
                            key={p.lot._id}
                            to={`/lots/${p.lot.lotCode}`}
                            className="link font-mono"
                          >
                            {p.lot.lotCode}
                          </Link>
                        ))}
                      </span>
                    </Info>
                  )}
                </dl>
                {isAdmin && (
                  <div className="no-print">
                    <BlockControl lot={lot} onChanged={reload} />
                  </div>
                )}
              </div>
            </section>

            <TraceSection lotCode={lot.lotCode} />

            <section>
              <h2 className="mb-3 text-lg font-semibold text-slate-800">Movement history</h2>
              <DataTable
                rows={movements}
                columns={[
                  { header: 'When', render: (m) => formatDateTime(m.createdAt) },
                  {
                    header: 'Action',
                    render: (m) => (
                      <span className={`font-medium ${ACTION_STYLES[m.action]}`}>{m.action}</span>
                    ),
                  },
                  {
                    header: 'Quantity',
                    className: 'text-right tabular-nums',
                    render: (m) => formatQty(m.qty, lot.item.unit),
                  },
                  {
                    header: 'Related lot',
                    render: (m) =>
                      m.relatedLot ? (
                        <Link to={`/lots/${m.relatedLot.lotCode}`} className="link font-mono">
                          {m.relatedLot.lotCode}
                        </Link>
                      ) : (
                        '—'
                      ),
                  },
                  { header: 'By', render: (m) => m.performedBy?.name || '—' },
                  { header: 'Note', render: (m) => m.note || '—' },
                ]}
              />
            </section>
          </div>
        )}
      </AsyncContent>
    </>
  );
}
