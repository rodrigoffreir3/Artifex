import { describe, it, expect } from 'vitest';
import { useDigitalTwin } from '../hooks/useDigitalTwin';

describe('useDigitalTwin hook (SPEC-018)', () => {
  it('should export the hook function', () => {
    expect(useDigitalTwin).toBeDefined();
    expect(typeof useDigitalTwin).toBe('function');
  });
});
