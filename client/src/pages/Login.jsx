import { useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { errorMessage, fieldErrors } from '../api/client';
import FormField from '../components/FormField';
import { Spinner } from '../components/States';

export default function Login() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ email: '', password: '' });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [errors, setErrors] = useState({});

  if (user) return <Navigate to="/" replace />;

  async function handleSubmit(event) {
    event.preventDefault();
    setSubmitting(true);
    setError('');
    setErrors({});
    try {
      const loggedIn = await login(form.email, form.password);
      // Back to the page that sent us here; otherwise admins land on the dashboard
      // and operators on the page they use most.
      const fallback = loggedIn.role === 'admin' ? '/' : '/produce';
      navigate(location.state?.from?.pathname || fallback, { replace: true });
    } catch (err) {
      setError(errorMessage(err));
      setErrors(fieldErrors(err));
    } finally {
      setSubmitting(false);
    }
  }

  const update = (field) => (e) => setForm({ ...form, [field]: e.target.value });

  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-sm">
        <h1 className="text-center text-3xl font-bold text-indigo-700">TraceFlow</h1>
        <p className="mt-1 mb-6 text-center text-sm text-slate-500">
          Raw material to finished product, one scan away.
        </p>
        <form onSubmit={handleSubmit} className="card space-y-4" noValidate>
          {error && (
            <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
              {error}
            </p>
          )}
          <FormField label="Email" htmlFor="email" error={errors.email}>
            <input
              id="email"
              type="email"
              autoComplete="username"
              className={`input ${errors.email ? 'input-error' : ''}`}
              value={form.email}
              onChange={update('email')}
              required
            />
          </FormField>
          <FormField label="Password" htmlFor="password" error={errors.password}>
            <input
              id="password"
              type="password"
              autoComplete="current-password"
              className={`input ${errors.password ? 'input-error' : ''}`}
              value={form.password}
              onChange={update('password')}
              required
            />
          </FormField>
          <button type="submit" className="btn-primary w-full" disabled={submitting}>
            {submitting && <Spinner className="h-4 w-4" />} Log in
          </button>
        </form>
      </div>
    </div>
  );
}
