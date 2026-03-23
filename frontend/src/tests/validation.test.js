import { describe, it, expect } from 'vitest';
import { validateSensorValue } from '../utils/validation';

describe('validateSensorValue', () => {
  it('should return valid floats within bounds unmodified (rounded to 1 decimal)', () => {
    expect(validateSensorValue(15.4, 2.0, 400.0)).toBe(15.4);
    expect(validateSensorValue(300.99, 2.0, 400.0)).toBe(301.0); 
  });

  it('should clamp values below minimum', () => {
    expect(validateSensorValue(1.5, 2.0, 400.0)).toBe(2.0);
    expect(validateSensorValue(-50, 2.0, 400.0)).toBe(2.0);
  });

  it('should clamp values above maximum', () => {
    expect(validateSensorValue(450.0, 2.0, 400.0)).toBe(400.0);
  });

  it('should handle invalid input types gracefully (Zero Trust)', () => {
    expect(validateSensorValue(null, 2.0, 400.0)).toBe(2.0);
    expect(validateSensorValue(undefined, 2.0, 400.0)).toBe(2.0);
    expect(validateSensorValue('invalid_string', 2.0, 400.0)).toBe(2.0);
    expect(validateSensorValue(NaN, 2.0, 400.0)).toBe(2.0);
  });
  
  it('should correctly fix decimals to 1', () => {
    expect(validateSensorValue(15.46, 2.0, 400.0)).toBe(15.5);
    expect(validateSensorValue(15.0001, 2.0, 400.0)).toBe(15.0);
  })
});
