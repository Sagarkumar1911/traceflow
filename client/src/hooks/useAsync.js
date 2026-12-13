import { useCallback, useEffect, useState } from 'react';

/**
 * Runs an async function (usually an API call) and tracks loading, error and data.
 * It runs again whenever a value in `deps` changes, or when reload() is called.
 * While reloading, the previous data stays visible (no flicker on pagination).
 *
 *   const { data, loading, error, reload } = useAsync(() => itemsApi.list(), []);
 */
export function useAsync(fn, deps) {
  const [tick, setTick] = useState(0);
  const key = JSON.stringify([...deps, tick]);
  const [result, setResult] = useState({ key: null, data: null, error: null });

  useEffect(() => {
    let cancelled = false;
    fn().then(
      (data) => !cancelled && setResult({ key, data, error: null }),
      (error) => !cancelled && setResult((prev) => ({ key, data: prev.data, error })),
    );
    // Ignore the answer if deps changed or the component unmounted meanwhile.
    return () => {
      cancelled = true;
    };
    // `key` already encodes deps; `fn` is a new closure on every render by design.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  const loading = result.key !== key;

  return { data: result.data, error: loading ? null : result.error, loading, reload };
}
