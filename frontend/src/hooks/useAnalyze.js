import { useCallback, useRef, useState } from 'react';
import { analyzeUrl } from '../services/video.js';

// status: idle | loading | success | error
export function useAnalyze() {
  const [state, setState] = useState({ status: 'idle', result: null, error: null });
  const requestId = useRef(0);

  const analyze = useCallback(async (url) => {
    const id = ++requestId.current;
    setState({ status: 'loading', result: null, error: null });
    const res = await analyzeUrl(url);
    if (id !== requestId.current) return; // a newer request superseded this one
    setState(res.ok ? { status: 'success', result: res.data, error: null } : { status: 'error', result: null, error: res.error });
  }, []);

  const reset = useCallback(() => {
    requestId.current += 1;
    setState({ status: 'idle', result: null, error: null });
  }, []);

  return { ...state, analyze, reset };
}
