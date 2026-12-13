import { useState } from 'react';
import { itemsApi } from '../api/resources';
import { errorMessage, fieldErrors } from '../api/client';
import { useAsync } from '../hooks/useAsync';
import { useToast } from '../hooks/useToast';
import PageHeader from '../components/PageHeader';
import DataTable from '../components/DataTable';
import FormField from '../components/FormField';
import { AsyncContent, EmptyState } from '../components/States';
import { TypeBadge } from '../components/StatusBadge';
import { TYPE_LABELS } from '../utils/format';

const UNITS = ['kg', 'pcs', 'ltr', 'm'];
const EMPTY_FORM = { code: '', name: '', type: 'raw', unit: 'kg' };

function CreateItemForm({ onCreated }) {
  const toast = useToast();
  const [form, setForm] = useState(EMPTY_FORM);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setSaving(true);
    setErrors({});
    try {
      const item = await itemsApi.create(form);
      toast.success(`Item ${item.code} created`);
      setForm(EMPTY_FORM);
      onCreated();
    } catch (err) {
      setErrors(fieldErrors(err));
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  const update = (field) => (e) => setForm({ ...form, [field]: e.target.value });

  return (
    <form onSubmit={handleSubmit} className="card mb-6 grid gap-4 sm:grid-cols-5 sm:items-start">
      <FormField label="Code" htmlFor="code" error={errors.code} hint="e.g. STEEL-SHEET">
        <input
          id="code"
          className="input uppercase"
          value={form.code}
          onChange={update('code')}
          required
        />
      </FormField>
      <FormField label="Name" htmlFor="name" error={errors.name}>
        <input id="name" className="input" value={form.name} onChange={update('name')} required />
      </FormField>
      <FormField label="Type" htmlFor="type" error={errors.type}>
        <select id="type" className="input" value={form.type} onChange={update('type')}>
          {Object.entries(TYPE_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </FormField>
      <FormField label="Unit" htmlFor="unit" error={errors.unit}>
        <select id="unit" className="input" value={form.unit} onChange={update('unit')}>
          {UNITS.map((u) => (
            <option key={u}>{u}</option>
          ))}
        </select>
      </FormField>
      <div className="sm:pt-6">
        <button type="submit" className="btn-primary w-full" disabled={saving}>
          Add item
        </button>
      </div>
    </form>
  );
}

function ItemRow({ item, onChanged }) {
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState({ name: item.name, unit: item.unit });
  const [busy, setBusy] = useState(false);

  async function save(changes, message) {
    setBusy(true);
    try {
      await itemsApi.update(item._id, changes);
      toast.success(message);
      setEditing(false);
      onChanged();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  if (editing) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <input
          className="input w-48"
          value={draft.name}
          onChange={(e) => setDraft({ ...draft, name: e.target.value })}
          aria-label="Name"
        />
        <select
          className="input w-24"
          value={draft.unit}
          onChange={(e) => setDraft({ ...draft, unit: e.target.value })}
          aria-label="Unit"
        >
          {UNITS.map((u) => (
            <option key={u}>{u}</option>
          ))}
        </select>
        <button
          type="button"
          className="btn-primary btn-sm"
          disabled={busy}
          onClick={() => save(draft, `${item.code} updated`)}
        >
          Save
        </button>
        <button type="button" className="btn-secondary btn-sm" onClick={() => setEditing(false)}>
          Cancel
        </button>
      </div>
    );
  }

  return (
    <div className="flex gap-2">
      <button type="button" className="btn-secondary btn-sm" onClick={() => setEditing(true)}>
        Edit
      </button>
      <button
        type="button"
        className="btn-secondary btn-sm"
        disabled={busy}
        onClick={() =>
          save(
            { isActive: !item.isActive },
            `${item.code} ${item.isActive ? 'deactivated' : 'activated'}`,
          )
        }
      >
        {item.isActive ? 'Deactivate' : 'Activate'}
      </button>
    </div>
  );
}

export default function Items() {
  const [type, setType] = useState('');
  const { data, loading, error, reload } = useAsync(
    () => itemsApi.list(type ? { type } : {}),
    [type],
  );

  return (
    <>
      <PageHeader
        title="Items"
        subtitle="Raw materials, semi-finished and finished items. Code and type cannot change once created."
      />
      <CreateItemForm onCreated={reload} />
      <div className="mb-3 flex gap-2">
        {['', 'raw', 'semi', 'finished'].map((value) => (
          <button
            key={value || 'all'}
            type="button"
            onClick={() => setType(value)}
            className={value === type ? 'btn-primary btn-sm' : 'btn-secondary btn-sm'}
          >
            {value ? TYPE_LABELS[value] : 'All'}
          </button>
        ))}
      </div>
      <AsyncContent
        loading={loading}
        error={error}
        data={data}
        onRetry={reload}
        isEmpty={(items) => items.length === 0}
        empty={
          <EmptyState title="No items yet">Add the first item with the form above.</EmptyState>
        }
      >
        {(items) => (
          <DataTable
            rows={items}
            columns={[
              {
                header: 'Code',
                render: (i) => <span className="font-mono font-medium">{i.code}</span>,
              },
              { header: 'Name', render: (i) => i.name },
              { header: 'Type', render: (i) => <TypeBadge type={i.type} /> },
              { header: 'Unit', render: (i) => i.unit },
              {
                header: 'Status',
                render: (i) =>
                  i.isActive ? (
                    <span className="text-emerald-700">Active</span>
                  ) : (
                    <span className="text-slate-500">Inactive</span>
                  ),
              },
              { header: 'Actions', render: (i) => <ItemRow item={i} onChanged={reload} /> },
            ]}
          />
        )}
      </AsyncContent>
    </>
  );
}
