import { useState } from 'react';
import { usersApi } from '../api/resources';
import { errorMessage, fieldErrors } from '../api/client';
import { useAsync } from '../hooks/useAsync';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import PageHeader from '../components/PageHeader';
import DataTable from '../components/DataTable';
import FormField from '../components/FormField';
import { AsyncContent, EmptyState } from '../components/States';
import { formatDate } from '../utils/format';

const EMPTY_FORM = { name: '', email: '', password: '', role: 'operator' };

function CreateUserForm({ onCreated }) {
  const toast = useToast();
  const [form, setForm] = useState(EMPTY_FORM);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setSaving(true);
    setErrors({});
    try {
      const user = await usersApi.create(form);
      toast.success(`${user.name} can now log in as ${user.role}`);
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
      <FormField label="Name" htmlFor="name" error={errors.name}>
        <input id="name" className="input" value={form.name} onChange={update('name')} required />
      </FormField>
      <FormField label="Email" htmlFor="email" error={errors.email}>
        <input
          id="email"
          type="email"
          className="input"
          value={form.email}
          onChange={update('email')}
          required
        />
      </FormField>
      <FormField
        label="Password"
        htmlFor="password"
        error={errors.password}
        hint="At least 8 characters"
      >
        <input
          id="password"
          type="password"
          autoComplete="new-password"
          className="input"
          value={form.password}
          onChange={update('password')}
          required
        />
      </FormField>
      <FormField label="Role" htmlFor="role" error={errors.role}>
        <select id="role" className="input" value={form.role} onChange={update('role')}>
          <option value="operator">Operator</option>
          <option value="admin">Admin</option>
        </select>
      </FormField>
      <div className="sm:pt-6">
        <button type="submit" className="btn-primary w-full" disabled={saving}>
          Create user
        </button>
      </div>
    </form>
  );
}

export default function Users() {
  const toast = useToast();
  const { user: me } = useAuth();
  const { data, loading, error, reload } = useAsync(() => usersApi.list(), []);
  const [busyId, setBusyId] = useState(null);

  async function update(user, changes, message) {
    setBusyId(user._id);
    try {
      await usersApi.update(user._id, changes);
      toast.success(message);
      reload();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <>
      <PageHeader title="Users" subtitle="Create operator accounts and switch access on or off." />
      <CreateUserForm onCreated={reload} />
      <AsyncContent
        loading={loading}
        error={error}
        data={data}
        onRetry={reload}
        isEmpty={(users) => users.length === 0}
        empty={<EmptyState title="No users" />}
      >
        {(users) => (
          <DataTable
            rows={users}
            columns={[
              { header: 'Name', render: (u) => u.name },
              { header: 'Email', render: (u) => u.email },
              {
                header: 'Role',
                render: (u) => (
                  <select
                    className="input w-32 py-1"
                    value={u.role}
                    disabled={u._id === me._id || busyId === u._id}
                    onChange={(e) =>
                      update(u, { role: e.target.value }, `${u.name} is now ${e.target.value}`)
                    }
                    aria-label={`Role of ${u.name}`}
                  >
                    <option value="operator">operator</option>
                    <option value="admin">admin</option>
                  </select>
                ),
              },
              {
                header: 'Status',
                render: (u) =>
                  u.isActive ? (
                    <span className="text-emerald-700">Active</span>
                  ) : (
                    <span className="text-slate-500">Deactivated</span>
                  ),
              },
              { header: 'Created', render: (u) => formatDate(u.createdAt) },
              {
                header: 'Actions',
                render: (u) =>
                  u._id === me._id ? (
                    <span className="text-xs text-slate-400">You</span>
                  ) : (
                    <button
                      type="button"
                      className="btn-secondary btn-sm"
                      disabled={busyId === u._id}
                      onClick={() =>
                        update(
                          u,
                          { isActive: !u.isActive },
                          `${u.name} ${u.isActive ? 'deactivated' : 'activated'}`,
                        )
                      }
                    >
                      {u.isActive ? 'Deactivate' : 'Activate'}
                    </button>
                  ),
              },
            ]}
          />
        )}
      </AsyncContent>
    </>
  );
}
