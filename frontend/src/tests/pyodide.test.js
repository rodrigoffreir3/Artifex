import { describe, it, expect, vi, beforeEach } from 'vitest';
import React from 'react';
import { usePyodide } from '../hooks/usePyodide';

// Mock the global Worker class
class MockWorker {
  constructor() {
    MockWorker.lastInstance = this;
    this.postMessage = vi.fn();
    this.terminate = vi.fn();
    this.onmessage = null;
  }
}
MockWorker.lastInstance = null;

global.Worker = MockWorker;

// Manual mocks of react hooks
let stateVal = 'loading';
const mockSetState = vi.fn((val) => {
  stateVal = val;
});

vi.mock('react', () => {
  return {
    useState: () => [stateVal, mockSetState],
    useEffect: (fn) => {
      // Simulate effect run
      fn();
    },
    useRef: (init) => ({ current: init }),
    useCallback: (fn) => fn,
  };
});

describe('usePyodide hook initialization', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    MockWorker.lastInstance = null;
    stateVal = 'loading';
  });

  it('should initialize worker and post init message', () => {
    const onResult = vi.fn();
    const onError = vi.fn();
    
    usePyodide(onResult, onError);
    
    expect(MockWorker.lastInstance).not.toBeNull();
    expect(MockWorker.lastInstance.postMessage).toHaveBeenCalledWith({ type: 'init' });
  });
});
