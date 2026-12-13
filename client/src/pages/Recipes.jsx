import { useState } from 'react';
import { itemsApi, recipesApi } from '../api/resources';
import { errorMessage, fieldErrors } from '../api/client';
import { useAsync } from '../hooks/useAsync';
import { useToast } from '../hooks/useToast';
import PageHeader from '../components/PageHeader';
import FormField from '../components/FormField';
import { AsyncContent, EmptyState } from '../components/States';
import { TypeBadge } from '../components/StatusBadge';
import { PREVIOUS_STAGE, TYPE_LABELS, formatQty, itemLabel } from '../utils/format';

const newRow = () => ({ key: crypto.randomUUID(), item: '', qtyPerUnit: '' });

/** Create a recipe, or replace the inputs of an existing one. */
function RecipeForm({ items, recipes, editing, onSaved, onCancel }) {
  const toast = useToast();
  const [outputItem, setOutputItem] = useState(editing?.outputItem._id || '');
  const [rows, setRows] = useState(
    editing
      ? editing.inputs.map((i) => ({
          key: crypto.randomUUID(),
          item: i.item._id,
          qtyPerUnit: String(i.qtyPerUnit),
        }))
      : [newRow()],
  );
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const output = items.find((i) => i._id === outputItem);
  const inputType = output ? PREVIOUS_STAGE[output.type] : null;
  const inputChoices = items.filter((i) => i.type === inputType && i.isActive);
  const withRecipe = new Set(recipes.map((r) => r.outputItem._id));
  const outputChoices = items.filter(
    (i) =>
      i.type !== 'raw' &&
      i.isActive &&
      (!withRecipe.has(i._id) || i._id === editing?.outputItem._id),
  );

  const updateRow = (key, field, value) =>
    setRows(rows.map((r) => (r.key === key ? { ...r, [field]: value } : r)));

  async function handleSubmit(event) {
    event.preventDefault();
    setSaving(true);
    setErrors({});
    const inputs = rows.map((r) => ({ item: r.item, qtyPerUnit: Number(r.qtyPerUnit) }));
    try {
      if (editing) {
        await recipesApi.update(editing._id, { inputs });
      } else {
        await recipesApi.create({ outputItem, inputs });
      }
      toast.success(`Recipe for ${output.code} saved`);
      onSaved();
    } catch (err) {
      setErrors(fieldErrors(err));
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="card mb-6 space-y-4">
      <h2 className="font-semibold text-slate-800">
        {editing ? `Edit recipe for ${editing.outputItem.code}` : 'New recipe'}
      </h2>
      <FormField
        label="Item to make (one unit)"
        htmlFor="outputItem"
        error={errors.outputItem}
        hint="Semi-finished items are made from raw items; finished items from semi-finished items."
      >
        <select
          id="outputItem"
          className="input max-w-md"
          value={outputItem}
          disabled={Boolean(editing)}
          onChange={(e) => {
            setOutputItem(e.target.value);
            setRows([newRow()]);
          }}
          required
        >
          <option value="">Choose an item…</option>
          {outputChoices.map((i) => (
            <option key={i._id} value={i._id}>
              {itemLabel(i)} ({TYPE_LABELS[i.type]})
            </option>
          ))}
        </select>
      </FormField>

      {output && (
        <div className="space-y-2">
          <p className="label">
            Inputs per one {output.unit} of {output.code}
          </p>
          {inputChoices.length === 0 && (
            <p className="text-sm text-amber-700">
              There are no active {TYPE_LABELS[inputType].toLowerCase()} items yet. Create them on
              the Items page first.
            </p>
          )}
          {rows.map((row, index) => {
            const chosen = items.find((i) => i._id === row.item);
            return (
              <div key={row.key} className="flex flex-wrap items-start gap-2">
                <div className="w-72">
                  <select
                    className={`input ${errors[`inputs.${index}.item`] ? 'input-error' : ''}`}
                    value={row.item}
                    onChange={(e) => updateRow(row.key, 'item', e.target.value)}
                    aria-label={`Input ${index + 1}`}
                    required
                  >
                    <option value="">Choose a {TYPE_LABELS[inputType].toLowerCase()} item…</option>
                    {inputChoices.map((i) => (
                      <option key={i._id} value={i._id}>
                        {itemLabel(i)}
                      </option>
                    ))}
                  </select>
                  {errors[`inputs.${index}.item`] && (
                    <p className="mt-1 text-xs text-red-600">{errors[`inputs.${index}.item`]}</p>
                  )}
                </div>
                <div className="w-40">
                  <input
                    type="number"
                    step="any"
                    min="0"
                    className={`input ${errors[`inputs.${index}.qtyPerUnit`] ? 'input-error' : ''}`}
                    placeholder="Qty per unit"
                    value={row.qtyPerUnit}
                    onChange={(e) => updateRow(row.key, 'qtyPerUnit', e.target.value)}
                    aria-label={`Quantity of input ${index + 1}`}
                    required
                  />
                  {errors[`inputs.${index}.qtyPerUnit`] && (
                    <p className="mt-1 text-xs text-red-600">
                      {errors[`inputs.${index}.qtyPerUnit`]}
                    </p>
                  )}
                </div>
                <span className="py-2 text-sm text-slate-500">{chosen?.unit}</span>
                {rows.length > 1 && (
                  <button
                    type="button"
                    className="btn-secondary btn-sm mt-1.5"
                    onClick={() => setRows(rows.filter((r) => r.key !== row.key))}
                  >
                    Remove
                  </button>
                )}
              </div>
            );
          })}
          {errors.inputs && <p className="text-xs text-red-600">{errors.inputs}</p>}
          <button
            type="button"
            className="btn-secondary btn-sm"
            onClick={() => setRows([...rows, newRow()])}
          >
            + Add input
          </button>
        </div>
      )}

      <div className="flex gap-2">
        <button type="submit" className="btn-primary" disabled={saving || !output}>
          Save recipe
        </button>
        {onCancel && (
          <button type="button" className="btn-secondary" onClick={onCancel}>
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}

function RecipeCard({ recipe, onEdit }) {
  const out = recipe.outputItem;
  return (
    <div className="card">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="font-mono font-semibold">{out.code}</span>
          <span className="text-slate-600">{out.name}</span>
          <TypeBadge type={out.type} />
        </div>
        <button type="button" className="btn-secondary btn-sm" onClick={onEdit}>
          Edit
        </button>
      </div>
      <p className="mb-2 text-xs text-slate-500">To make 1 {out.unit}:</p>
      <ul className="space-y-1 text-sm">
        {recipe.inputs.map((input) => (
          <li key={input.item._id} className="flex justify-between">
            <span>{itemLabel(input.item)}</span>
            <span className="tabular-nums">{formatQty(input.qtyPerUnit, input.item.unit)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function Recipes() {
  const recipes = useAsync(() => recipesApi.list(), []);
  const items = useAsync(() => itemsApi.list(), []);
  const [editing, setEditing] = useState(null);
  const [formKey, setFormKey] = useState(0);

  const loading = recipes.loading || items.loading;
  const error = recipes.error || items.error;
  const data = recipes.data && items.data ? { recipes: recipes.data, items: items.data } : null;
  const retry = () => {
    recipes.reload();
    items.reload();
  };

  function handleSaved() {
    setEditing(null);
    setFormKey((k) => k + 1); // fresh, empty form
    recipes.reload();
  }

  return (
    <>
      <PageHeader
        title="Recipes (BOM)"
        subtitle="What goes into one unit of each semi-finished and finished item. Operators' production uses these automatically."
      />
      <AsyncContent loading={loading} error={error} data={data} onRetry={retry}>
        {({ recipes: list, items: allItems }) => (
          <>
            <RecipeForm
              key={editing ? `edit-${editing._id}` : `new-${formKey}`}
              items={allItems}
              recipes={list}
              editing={editing}
              onSaved={handleSaved}
              onCancel={editing ? () => setEditing(null) : null}
            />
            {list.length === 0 ? (
              <EmptyState title="No recipes yet">
                Create items first, then define what each semi-finished and finished item is made
                of.
              </EmptyState>
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {list.map((recipe) => (
                  <RecipeCard
                    key={recipe._id}
                    recipe={recipe}
                    onEdit={() => {
                      setEditing(recipe);
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                  />
                ))}
              </div>
            )}
          </>
        )}
      </AsyncContent>
    </>
  );
}
