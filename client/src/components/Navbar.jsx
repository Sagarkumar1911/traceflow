import { NavLink } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';

const LINKS = [
  { to: '/', label: 'Dashboard', end: true },
  { to: '/receive', label: 'Receive' },
  { to: '/produce', label: 'Produce' },
  { to: '/lots', label: 'Lots' },
  { to: '/scan', label: 'Scan' },
  { to: '/items', label: 'Items', admin: true },
  { to: '/recipes', label: 'Recipes', admin: true },
  { to: '/users', label: 'Users', admin: true },
  { to: '/reconciliation', label: 'Reconciliation', admin: true },
];

export default function Navbar() {
  const { user, isAdmin, logout } = useAuth();

  const linkClass = ({ isActive }) =>
    `rounded-md px-3 py-1.5 text-sm font-medium ${
      isActive
        ? 'bg-indigo-50 text-indigo-700'
        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
    }`;

  return (
    <header className="no-print border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
        <span className="text-lg font-bold text-indigo-700">TraceFlow</span>
        <nav className="flex flex-1 flex-wrap gap-1" aria-label="Main">
          {LINKS.filter((link) => !link.admin || isAdmin).map((link) => (
            <NavLink key={link.to} to={link.to} end={link.end} className={linkClass}>
              {link.label}
            </NavLink>
          ))}
        </nav>
        <div className="flex items-center gap-3 text-sm">
          <span className="text-slate-600">
            {user.name}{' '}
            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-500">
              {user.role}
            </span>
          </span>
          <button type="button" className="btn-secondary btn-sm" onClick={logout}>
            Log out
          </button>
        </div>
      </div>
    </header>
  );
}
