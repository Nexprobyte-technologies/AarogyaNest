import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Small data-loading hook: keeps data, loading, refreshing and error state.
 * `fetcher` is called on mount; pass dependencies that should trigger a reload.
 */
export function useLoad(fetcher, deps = []) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const run = useCallback(async (mode = 'load') => {
    if (mode === 'refresh') setRefreshing(true);
    else if (mode === 'load') setLoading(true);
    if (mode !== 'silent') setError('');
    try {
      const result = await fetcherRef.current();
      setData(result);
      setError('');
      return result;
    } catch (err) {
      if (mode !== 'silent') setError(err?.message || 'Something went wrong.');
      return null;
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    run('load');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  const reload = useCallback(() => run('load'), [run]);
  const refresh = useCallback(() => run('refresh'), [run]);
  const silent = useCallback(() => run('silent'), [run]);

  return { data, loading, refreshing, error, reload, refresh, silent, setData, setError, run };
}
