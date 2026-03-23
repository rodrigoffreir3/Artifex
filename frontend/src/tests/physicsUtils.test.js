import { describe, it, expect } from 'vitest';
import { mapPwmToForce } from '../utils/physicsUtils';

describe('physicsUtils: mapPwmToForce', () => {
  const MAX_FORCE = 0.005;

  it('should return 0 for undefined, null, or NaN inputs (Zero Trust)', () => {
    expect(mapPwmToForce(null)).toBe(0);
    expect(mapPwmToForce(undefined)).toBe(0);
    expect(mapPwmToForce('invalid')).toBe(0);
    expect(mapPwmToForce(NaN)).toBe(0);
  });

  it('should ignore values in deadzone (< 10 PWM)', () => {
    expect(mapPwmToForce(5)).toBe(0);
    expect(mapPwmToForce(9)).toBe(0);
  });

  it('should map valid PWM to correct force scalar', () => {
    expect(mapPwmToForce(255, MAX_FORCE)).toBe(MAX_FORCE);
    expect(mapPwmToForce(127.5, MAX_FORCE)).toBe(MAX_FORCE / 2);
  });

  it('should clamp extreme values to physical boundaries', () => {
    expect(mapPwmToForce(-550)).toBe(0);
    expect(mapPwmToForce(1000, MAX_FORCE)).toBe(MAX_FORCE);
  });
});
