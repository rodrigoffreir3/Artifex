import { describe, it, expect } from 'vitest';
import { transpileEventsToPython } from '../utils/eventCodegen';

describe('transpileEventsToPython', () => {
  it('condição "always" gera "if True:"', () => {
    const py = transpileEventsToPython([
      { conditions: [{ type: 'always' }], actions: [{ type: 'print', value: 'oi' }] }
    ]);
    expect(py).toMatch(/if True:/);
    expect(py).toContain('print("oi")');
  });

  it('condição "timer" gera variável _t{idx} e reseta após o corpo', () => {
    const py = transpileEventsToPython([
      { conditions: [{ type: 'timer', value: 500 }], actions: [{ type: 'digital-write', pin: 13, value: 1 }] }
    ]);
    expect(py).toContain('_t0 = time.time()');
    expect(py).toMatch(/\(time\.time\(\) - _t0\) \* 1000 >= 500/);
    expect(py.split('_t0 = time.time()').length - 1).toBe(2); // init + reset
  });

  it('duas regras timer têm variáveis independentes _t0 e _t1', () => {
    const py = transpileEventsToPython([
      { conditions: [{ type: 'timer', value: 500 }], actions: [{ type: 'digital-write', pin: 13, value: 1 }] },
      { conditions: [{ type: 'timer', value: 1000 }], actions: [{ type: 'digital-write', pin: 13, value: 0 }] },
    ]);
    expect(py).toContain('_t0 = time.time()');
    expect(py).toContain('_t1 = time.time()');
  });

  it('condição "analog" usa pino, operador e valor configurados', () => {
    const py = transpileEventsToPython([
      { conditions: [{ type: 'analog', pin: 12, op: '<', value: 300 }], actions: [{ type: 'print', value: 'escuro' }] }
    ]);
    expect(py).toContain('analogRead(12) < 300');
  });

  it('condição "digital" usa pino e estado configurados', () => {
    const py = transpileEventsToPython([
      { conditions: [{ type: 'digital', pin: 14, value: 1 }], actions: [{ type: 'print', value: 'movimento' }] }
    ]);
    expect(py).toContain('digitalRead(14) == 1');
  });

  it('múltiplas condições na mesma regra são unidas com "and"', () => {
    const py = transpileEventsToPython([
      { conditions: [
          { type: 'analog', pin: 12, op: '<', value: 300 },
          { type: 'digital', pin: 14, value: 1 },
        ], actions: [{ type: 'print', value: 'x' }] }
    ]);
    expect(py).toMatch(/analogRead\(12\) < 300 and digitalRead\(14\) == 1/);
  });

  it('ação "digital-write" gera digitalWrite(pin, value)', () => {
    const py = transpileEventsToPython([
      { conditions: [{ type: 'always' }], actions: [{ type: 'digital-write', pin: 13, value: 1 }] }
    ]);
    expect(py).toContain('digitalWrite(13, 1)');
  });

  it('ação "analog-write" gera analogWrite(pin, value)', () => {
    const py = transpileEventsToPython([
      { conditions: [{ type: 'always' }], actions: [{ type: 'analog-write', pin: 9, value: 128 }] }
    ]);
    expect(py).toContain('analogWrite(9, 128)');
  });

  it('ação "pwm-write" gera pwmWrite(pin, value, duty)', () => {
    const py = transpileEventsToPython([
      { conditions: [{ type: 'always' }], actions: [{ type: 'pwm-write', pin: 15, value: 90, duty: 75 }] }
    ]);
    expect(py).toContain('pwmWrite(15, 90, 75)');
  });

  it('ação "wait-ms" gera time.sleep em segundos', () => {
    const py = transpileEventsToPython([
      { conditions: [{ type: 'always' }], actions: [{ type: 'wait-ms', value: 250 }] }
    ]);
    expect(py).toContain('time.sleep(250 / 1000.0)');
  });

  it('ação "print" escapa aspas duplas na mensagem', () => {
    const py = transpileEventsToPython([
      { conditions: [{ type: 'always' }], actions: [{ type: 'print', value: 'diz "oi"' }] }
    ]);
    expect(py).toContain('print("diz \\"oi\\"")');
  });

  it('regra sem ações gera "pass"', () => {
    const py = transpileEventsToPython([
      { conditions: [{ type: 'always' }], actions: [] }
    ]);
    expect(py).toContain('pass');
  });

  it('múltiplas regras mantêm a ordem de entrada no código gerado', () => {
    const py = transpileEventsToPython([
      { conditions: [{ type: 'always' }], actions: [{ type: 'print', value: 'primeiro' }] },
      { conditions: [{ type: 'always' }], actions: [{ type: 'print', value: 'segundo' }] },
    ]);
    const posPrimeiro = py.indexOf('primeiro');
    const posSegundo = py.indexOf('segundo');
    expect(posPrimeiro).toBeGreaterThan(-1);
    expect(posSegundo).toBeGreaterThan(posPrimeiro);
  });
});
