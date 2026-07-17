import { useState, useEffect, useRef } from 'react';

export function usePyodide(onResult, onError) {
  const workerRef = useRef(null);
  const [status, setStatus] = useState('loading'); // loading | ready | running | error

  useEffect(() => {
    const worker = new Worker(new URL('../workers/pyodide.worker.js', import.meta.url), { type: 'module' });
    
    worker.postMessage({ type: 'init' });
    
    worker.onmessage = (e) => {
      const { type, status: workerStatus, message, output, actions } = e.data;
      
      if (type === 'ready') {
        setStatus('ready');
      } else if (type === 'status') {
        setStatus(workerStatus);
      } else if (type === 'error') {
        setStatus('error');
        if (onError) onError(message);
      } else if (type === 'realtime_update') {
        if (onResult) onResult({ output, actions, isRealtime: true });
      } else if (type === 'result') {
        setStatus('ready');
        if (onResult) onResult({ output, actions, isRealtime: false });
      }
    };

    workerRef.current = worker;

    return () => {
      worker.terminate();
    };
  }, [onResult, onError]);

  const run = (code, pinState) => {
    if (workerRef.current) {
      setStatus('running');
      workerRef.current.postMessage({ type: 'run', payload: { code, pinState } });
    }
  };

  const stop = () => {
    if (workerRef.current) {
      workerRef.current.postMessage({ type: 'stop' });
      setStatus('ready');
    }
  };

  const injectSignal = (pin, value) => {
    if (workerRef.current) {
      workerRef.current.postMessage({ type: 'inject_signal', payload: { pin, value } });
    }
  };

  return { status, run, stop, injectSignal };
}
export default usePyodide;
