import { useState } from 'react';
import { productionApi, recipesApi } from '../api/resources';
import { errorMessage } from '../api/client';
import { useAsync } from '../hooks/useAsync';
import { useToast } from '../hooks/useToast';
import PageHeader from '../components/PageHeader';
import FormField from '../components/FormField';
import NewLotCard from '../components/NewLotCard';
import { AsyncContent, EmptyState, Spinner } from '../components/States';
import { TypeBadge } from '../components/StatusBadge';
import { formatQty, itemLabel } from '../utils/format';

/** The plan returned by /production/preview: what will be used, from which lots. */
function PlanView({ plan }) {
  return (
    <div className="space-y-4">
      {plan.requirements.map((req) => {
        const short = plan.shortages.find((s) => s.item.id === req.item.id);
        return (
          <div key={req.item.id} className="rounded-md border border-slate-200 bg-white">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-2.5">
              <span className="font-medium">{itemLabel(req.item)}</span>
              <span className="text-sm text-slate-600">
                Needs <strong>{formatQty(req.required, req.item.unit)}</strong> ({req.qtyPerUnit} ×{' '}
                {plan.quantity}) · in stock {formatQty(req.available, req.item.unit)}
              </span>
            </div>
            {req.allocations.length > 0 && (
              <ul className="divide-y divide-slate-100 text-sm">
                {req.allocations.map((a) => (
                  <li key={a.lotId} className="flex justify-between px-4 py-2">
                    <span className="font-mono">{a.lotCode}</span>
                    <span className="text-slate-600">
                      take {formatQty(a.qtyUsed, req.item.unit)} of{' '}
                      {formatQty(a.lotRemainingQty, req.item.unit)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {short && (
              <p className="bg-red-50 px-4 py-2 text-sm text-red-700">
                Short by {formatQty(short.missing, req.item.unit)}. Receive or produce more{' '}
                {req.item.code} first.
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
}

export default function Produce() {
  const toast = useToast();
  const recipes = useAsync(() => recipesApi.list(), []);
  const [outputItemId, setOutputItemId] = useState('');
  const [quantity, setQuantity] = useState('');
  const [plan, setPlan] = useState(null);
  // One id per confirmed attempt: a double click or a retry sends the same id,
  // and the server answers with the lot it already made instead of producing twice.
  const [requestId, setRequestId] = useState(null);
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState(null);

  // Changing what to make invalidates the preview.
  const change = (setter) => (e) => {
    setter(e.target.value);
    setPlan(null);
  };

  async function handlePreview(event) {
    event.preventDefault();
    setBusy(true);
    try {
      const result = await productionApi.preview({ outputItemId, quantity: Number(quantity) });
      setPlan(result);
      setRequestId(crypto.randomUUID());
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirm() {
    setBusy(true);
    try {
      const { lot } = await productionApi.produce({
        outputItemId,
        quantity: Number(quantity),
        requestId,
      });
      toast.success(
        `Produced ${formatQty(lot.quantity, lot.item.unit)} of ${lot.item.code} as ${lot.lotCode}`,
      );
      setCreated(lot);
      setPlan(null);
      setQuantity('');
    } catch (err) {
      toast.error(errorMessage(err));
      // Stock may have changed since the preview: show the up-to-date plan.
      if (err.response?.status === 409) setPlan(null);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader
        title="Produce"
        subtitle="Choose what to make and how much. The system picks input lots oldest first from the recipe."
      />
      {created ? (
        <NewLotCard
          lot={created}
          title="Production recorded"
          anotherLabel="Produce more"
          onAnother={() => setCreated(null)}
        />
      ) : (
        <AsyncContent
          loading={recipes.loading}
          error={recipes.error}
          data={recipes.data}
          onRetry={recipes.reload}
          isEmpty={(list) => list.length === 0}
          empty={
            <EmptyState title="Nothing can be produced yet">
              An admin needs to define recipes (BOMs) first.
            </EmptyState>
          }
        >
          {(list) => {
            const outputs = list.map((r) => r.outputItem).filter((i) => i.isActive);
            const selected = outputs.find((i) => i._id === outputItemId);
            return (
              <div className="grid gap-6 lg:grid-cols-[22rem_1fr]">
                <form onSubmit={handlePreview} className="card h-fit space-y-4">
                  <FormField label="Item to produce" htmlFor="outputItemId">
                    <select
                      id="outputItemId"
                      className="input"
                      value={outputItemId}
                      onChange={change(setOutputItemId)}
                      required
                    >
                      <option value="">Choose an item…</option>
                      {outputs.map((i) => (
                        <option key={i._id} value={i._id}>
                          {itemLabel(i)}
                        </option>
                      ))}
                    </select>
                  </FormField>
                  {selected && <TypeBadge type={selected.type} />}
                  <FormField
                    label={`Quantity${selected ? ` (${selected.unit})` : ''}`}
                    htmlFor="quantity"
                  >
                    <input
                      id="quantity"
                      type="number"
                      step="any"
                      min="0"
                      className="input"
                      value={quantity}
                      onChange={change(setQuantity)}
                      required
                    />
                  </FormField>
                  <button type="submit" className="btn-secondary w-full" disabled={busy}>
                    {busy && !plan && <Spinner className="h-4 w-4" />} Preview
                  </button>
                </form>

                <div>
                  {!plan ? (
                    <EmptyState title="No preview yet">
                      Preview to see exactly which lots will be used before anything changes.
                    </EmptyState>
                  ) : (
                    <div className="space-y-4">
                      <h2 className="text-lg font-semibold text-slate-800">
                        Plan for {formatQty(plan.quantity, plan.outputItem.unit)} of{' '}
                        {plan.outputItem.code}
                      </h2>
                      <PlanView plan={plan} />
                      {plan.canProduce ? (
                        <button
                          type="button"
                          className="btn-primary"
                          onClick={handleConfirm}
                          disabled={busy}
                        >
                          {busy && <Spinner className="h-4 w-4" />} Confirm production
                        </button>
                      ) : (
                        <p className="text-sm font-medium text-red-700">
                          Not enough stock. Nothing has been changed.
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          }}
        </AsyncContent>
      )}
    </>
  );
}
