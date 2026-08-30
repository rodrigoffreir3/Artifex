import { describe, it, expect } from 'vitest';
import { transpileEventsToPython } from '../utils/eventCodegen';
import { mapPwmToForce } from '../utils/physicsUtils';
import { validateSensorValue } from '../utils/validation';
import { getRangeForPin, PIN_DEFAULTS } from '../config/pinDefaults';

describe('E2E Studio Simulation and Codegen Flow', () => {
  it('executes end-to-end flow: Event Sheet -> Python Codegen -> Physics Mapping', () => {
    // 1. Definição de regras na Folha de Eventos
    const events = [
      {
        id: "evt_1",
        conditions: [
          { id: "c1", type: "analog", pin: PIN_DEFAULTS['HC-SR04'], op: "<", value: 20 }
        ],
        actions: [
          { id: "a1", type: "analog-write", pin: PIN_DEFAULTS['MOTOR_LEFT'], value: 0 },
          { id: "a2", type: "digital-write", pin: PIN_DEFAULTS['LED'], value: 1 },
          { id: "a3", type: "print", value: '"Obstaculo detectado!"' }
        ]
      },
      {
        id: "evt_2",
        conditions: [
          { id: "c2", type: "analog", pin: PIN_DEFAULTS['HC-SR04'], op: ">=", value: 20 }
        ],
        actions: [
          { id: "a4", type: "analog-write", pin: PIN_DEFAULTS['MOTOR_LEFT'], value: 200 },
          { id: "a5", type: "digital-write", pin: PIN_DEFAULTS['LED'], value: 0 }
        ]
      }
    ];

    // 2. Transpilação determinística para Python
    const pythonCode = transpileEventsToPython(events);
    expect(pythonCode).toContain('analogRead(11) < 20');
    expect(pythonCode).toContain('analogWrite(9, 0)');
    expect(pythonCode).toContain('digitalWrite(13, 1)');
    expect(pythonCode).toContain('analogRead(11) >= 20');
    expect(pythonCode).toContain('analogWrite(9, 200)');

    // 3. Validação de sinais recebidos do sensor de distância (Zero Trust)
    const rawDistance = 18.5;
    const { min, max } = getRangeForPin(11);
    const validatedDistance = validateSensorValue(rawDistance, min, max);
    expect(validatedDistance).toBe(18.5);

    // 4. Mapeamento de força física na Arena 2D para motor PWM 200
    const motorPwm = 200;
    const force = mapPwmToForce(motorPwm);
    expect(force).toBeGreaterThan(0);
    expect(force).toBeLessThanOrEqual(0.005);
    expect(typeof force).toBe('number');
  });
});
