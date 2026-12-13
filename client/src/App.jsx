import { Suspense, lazy } from 'react';
import { Route, Routes } from 'react-router-dom';
import { LoadingState } from './components/States';
import Layout from './components/Layout';
import ProtectedRoute from './routes/ProtectedRoute';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Items from './pages/Items';
import Recipes from './pages/Recipes';
import Users from './pages/Users';
import ReceiveLot from './pages/ReceiveLot';
import Produce from './pages/Produce';
import Lots from './pages/Lots';
import LotDetail from './pages/LotDetail';
import Reconciliation from './pages/Reconciliation';
import NotFound from './pages/NotFound';

// The camera library is large and only this page needs it, so it loads on demand.
const Scan = lazy(() => import('./pages/Scan'));

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />

      {/* Any logged-in user */}
      <Route element={<ProtectedRoute />}>
        <Route element={<Layout />}>
          <Route index element={<Dashboard />} />
          <Route path="receive" element={<ReceiveLot />} />
          <Route path="produce" element={<Produce />} />
          <Route path="lots" element={<Lots />} />
          <Route path="lots/:lotCode" element={<LotDetail />} />
          <Route
            path="scan"
            element={
              <Suspense fallback={<LoadingState label="Loading scanner…" />}>
                <Scan />
              </Suspense>
            }
          />

          {/* Admin only */}
          <Route element={<ProtectedRoute roles={['admin']} />}>
            <Route path="items" element={<Items />} />
            <Route path="recipes" element={<Recipes />} />
            <Route path="users" element={<Users />} />
            <Route path="reconciliation" element={<Reconciliation />} />
          </Route>

          <Route path="*" element={<NotFound />} />
        </Route>
      </Route>
    </Routes>
  );
}
