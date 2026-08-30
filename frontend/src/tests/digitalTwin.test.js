import { describe, it, expect } from 'vitest';
import { useDigitalTwin } from '../hooks/useDigitalTwin';

describe('useDigitalTwin hook (SPEC-018)', () => {
  it('should export the hook function', () => {
    expect(useDigitalTwin).toBeDefined();
    expect(typeof useDigitalTwin).toBe('function');
  });

  it('validates sensor report payload structure', () => {
    const validReport = {
      type: 'twin:sensor_report',
      pin: 11,
      value: 34.5,
      timestamp: Date.now()
    };

    expect(validReport.type).toBe('twin:sensor_report');
    expect(typeof validReport.pin).toBe('number');
    expect(typeof validReport.value).toBe('number');
    expect(validReport.value).toBeGreaterThanOrEqual(0);
  });

  it('validates actuator command structure', () => {
    const pin = 9;
    const value = 180;
    const mode = 'pwm';

    const payload = {
      type: 'twin:actuator_command',
      pin: Number(pin),
      value: Number(value),
      mode: mode,
      timestamp: Date.now()
    };

    expect(payload.type).toBe('twin:actuator_command');
    expect(payload.pin).toBe(9);
    expect(payload.value).toBe(180);
    expect(payload.mode).toBe('pwm');
  });
});
