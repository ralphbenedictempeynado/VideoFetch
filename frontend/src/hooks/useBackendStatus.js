import { useCallback, useEffect, useState } from 'react';
import { getHealth, toApiError } from '../services/api.js';

// Polls the real /api/health endpoint. States: checking | online | degraded | offline.
export function useBackendStatus() {
  const [state, setState] = useState({ status: 'checking', detail: '' });

  const check = useCallback(async () => {
    setState((s) => ({ ...s, status: 'checking' }));
    try {
      const data = await getHealth();
      setState({
        status: data.success ? 'online' : 'degraded',
        detail: data.success ? 'API and database connected' : 'API up, database unavailable',
      });
    } catch (err) {
      setState({ status: 'offline', detail: toApiError(err).message });
    }
  }, []);

  useEffect(() => {
    // Initial check runs once on mount; setState happens after the async request resolves.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    check();
  }, [check]);

  return { ...state, recheck: check };
}
