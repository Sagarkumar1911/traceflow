import { useState } from 'react';
import { itemsApi, lotsApi } from '../api/resources';
import { errorMessage, fieldErrors } from '../api/client';
import { useAsync } from '../hooks/useAsync';
import { useToast } from '../hooks/useToast';
import PageHeader from '../components/PageHeader';
import FormField from '../components/FormField';
import NewLotCard from '../components/NewLotCard';
import { AsyncContent, EmptyState } from '../components/States';
import { formatQty, itemLabel } from '../utils/format';

const EMPTY_FORM = { itemId: '', quantity: '', supplier: '', note: '' };

export default function ReceiveLot() {
  const toast = useToast();
  const items = useAsync(() => itemsApi.list({ type: 'raw', active: true }), []);
  const [form, setForm] = useState(EMPTY_FORM);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [created, setCreated] = useState(null);

  async function handleSubmit(event) {
    event.preventDefault();
    setSaving(true);
    setErrors({});
    try {
      const lot = await lotsApi.receive({
        itemId: form.itemId,
        quantity: Number(form.quantity),
        supplier: form.supplier,
        note: form.note || undefined,
      });
      toast.success(
        `Received ${formatQty(lot.quantity, lot.item.unit)} of ${lot.item.code} as ${lot.lotCode}`,
      );
      setCreated(lot);
      setForm(EMPTY_FORM);
    } catch (err) {
      setErrors(fieldErrors(err));
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  const update = (field) => (e) => setForm({ ...form, [field]: e.target.value });
  const selected = items.data?.find((i) => i._id === form.itemId);

  return (
    <>
      <PageHeader
        title="Receive raw material"
        subtitle="Record an incoming lot. It gets a lot code and a QR label."
      />
      {created ? (
        <NewLotCard
          lot={created}
          title="Lot received"
          anotherLabel="Receive another lot"
          onAnother={() => setCreated(null)}
        />
      ) : (
        <AsyncContent
          loading={items.loading}
          error={items.error}
          data={items.data}
          onRetry={items.reload}
          isEmpty={(list) => list.length === 0}
          empty={
            <EmptyState title="No raw material items">
              An admin needs to create raw items first.
            </EmptyState>
          }
        >
          {(rawItems) => (
            <form onSubmit={handleSubmit} className="card max-w-xl space-y-4">
              <FormField label="Raw material" htmlFor="itemId" error={errors.itemId}>
                <select
                  id="itemId"
                  className="input"
                  value={form.itemId}
                  onChange={update('itemId')}
                  required
                >
                  <option value="">Choose an item…</option>
                  {rawItems.map((i) => (
                    <option key={i._id} value={i._id}>
                      {itemLabel(i)} ({i.unit})
                    </option>
                  ))}
                </select>
              </FormField>
              <FormField
                label={`Quantity${selected ? ` (${selected.unit})` : ''}`}
                htmlFor="quantity"
                error={errors.quantity}
              >
                <input
                  id="quantity"
                  type="number"
                  step="any"
                  min="0"
                  className="input"
                  value={form.quantity}
                  onChange={update('quantity')}
                  required
                />
              </FormField>
              <FormField label="Supplier" htmlFor="supplier" error={errors.supplier}>
                <input
                  id="supplier"
                  className="input"
                  value={form.supplier}
                  onChange={update('supplier')}
                  required
                />
              </FormField>
              <FormField label="Note (optional)" htmlFor="note" error={errors.note}>
                <input
                  id="note"
                  className="input"
                  value={form.note}
                  onChange={update('note')}
                  placeholder="e.g. invoice number"
                />
              </FormField>
              <button type="submit" className="btn-primary" disabled={saving}>
                Receive lot
              </button>
            </form>
          )}
        </AsyncContent>
      )}
    </>
  );
}
