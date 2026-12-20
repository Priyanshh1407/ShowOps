import { useCallback, useEffect, useRef, useState } from 'react';

const SLOW_AFTER_MS = 4000;

/**
 * Runs `fetcher` when the component mounts or `deps` change.
 *  - `loading` is true only until the first answer, so a background refetch never flashes a loader.
 *  - `slow` turns true after 4 s of loading (a sleeping free-tier server).
 *  - `pollMs` refetches on an interval and clears it on unmount.
 */
export function useApi(fetcher, deps = [], { pollMs } = {}) {
  const [state, setState] = useState({ data: null, error: null, loading: true });
  const [slow, setSlow] = useState(false);
  const [syncedAt, setSyncedAt] = useState(null);
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;
  const seq = useRef(0);

  const run = useCallback(async () => {
    const mine = ++seq.current;
    try {
      const data = await fetcherRef.current();
      if (mine !== seq.current) return;
      setState({ data, error: null, loading: false });
      setSyncedAt(Date.now());
    } catch (error) {
      if (mine !== seq.current) return;
      // Keep the last good data on screen if a background refresh fails.
      setState((s) => ({ data: s.data, error, loading: false }));
    }
  }, []);

  useEffect(() => {
    setState({ data: null, error: null, loading: true });
    setSlow(false);
    run();
    const timer = pollMs ? setInterval(run, pollMs) : null;
    return () => {
      seq.current += 1; // ignore answers that arrive after unmount or a deps change
      if (timer) clearInterval(timer);
    };
  }, [...deps, pollMs, run]);

  useEffect(() => {
    if (!state.loading) return undefined;
    const t = setTimeout(() => setSlow(true), SLOW_AFTER_MS);
    return () => clearTimeout(t);
  }, [state.loading]);

  return { ...state, slow, syncedAt, refetch: run };
}
