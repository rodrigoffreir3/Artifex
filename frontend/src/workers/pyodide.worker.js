let pyodide = null;

async function init() {
  const { loadPyodide } = await import("https://cdn.jsdelivr.net/pyodide/v0.27.0/full/pyodide.mjs");
  pyodide = await loadPyodide({
    indexURL: "https://cdn.jsdelivr.net/pyodide/v0.27.0/full/"
  });
  self.postMessage({ type: 'ready' });
}

function buildSandboxedCode(userCode) {
  const prefix = `
import time as _time
import sys as _sys
import types as _types

def analogRead(pin):
    return float(_pin_state.get(str(pin), 0))

def digitalRead(pin):
    return int(_pin_state.get(str(pin), 0))

def digitalWrite(pin, value):
    _gpio_actions.append({'type': 'D', 'pin': int(pin), 'value': int(value)})

def analogWrite(pin, value):
    _gpio_actions.append({'type': 'A', 'pin': int(pin), 'value': float(value)})

def pwmWrite(pin, value, duty=50):
    _gpio_actions.append({'type': 'PWM', 'pin': int(pin), 'value': float(value), 'duty': float(duty)})

class _GPIO:
    BCM = 11; BOARD = 10; OUT = 0; IN = 1; HIGH = 1; LOW = 0
    def setmode(self, *a): pass
    def setup(self, *a): pass
    def setwarnings(self, *a): pass
    def output(self, pin, val): digitalWrite(pin, val)
    def input(self, pin): return digitalRead(pin)
    def cleanup(self, *a): pass

GPIO = _GPIO()

# Registra RPi e RPi.GPIO em sys.modules para compatibilidade com 'import RPi.GPIO as GPIO'
_rpi = _types.ModuleType('RPi')
_rpi_gpio = _types.ModuleType('RPi.GPIO')
for _attr in ['BCM', 'BOARD', 'OUT', 'IN', 'HIGH', 'LOW', 'setmode', 'setup', 'setwarnings', 'output', 'input', 'cleanup']:
    setattr(_rpi_gpio, _attr, getattr(GPIO, _attr))
_rpi.GPIO = _rpi_gpio
_sys.modules['RPi'] = _rpi
_sys.modules['RPi.GPIO'] = _rpi_gpio

def _set_pin(pin, val):
    _pin_state[str(pin)] = float(val)

class _print:
    def __call__(self, *args, **kwargs):
        if len(_output_buffer) >= 1000:
            return
        _output_buffer.append(' '.join(str(a) for a in args))

print = _print()

_orig_sleep = _time.sleep

def _sleep_impl(seconds):
    import js
    import json
    # Envia atualizações em tempo real para a UI principal se houver logs ou ações
    if len(_output_buffer) > 0 or len(_gpio_actions) > 0:
        _msg = json.dumps({
            'type': 'realtime_update',
            'output': list(_output_buffer),
            'actions': list(_gpio_actions)
        })
        js.postMessage(js.JSON.parse(_msg))
        _output_buffer.clear()
        _gpio_actions.clear()

    deadline = _time.monotonic() + max(0.0, float(seconds))
    while _time.monotonic() < deadline:
        if _stop_requested:
            raise SystemExit("Simulação interrompida pelo usuário")
        _orig_sleep(0.01)

_time.sleep = _sleep_impl
`;
  return prefix + "\n" + userCode;
}

let AST_GUARD_SCRIPT = null;

async function loadAstGuard() {
  if (AST_GUARD_SCRIPT) return AST_GUARD_SCRIPT;
  const response = await fetch('/ast_guard.py');
  if (!response.ok) {
    throw new Error('Falha ao carregar ast_guard.py — bloqueando por segurança (fail closed)');
  }
  AST_GUARD_SCRIPT = await response.text();
  return AST_GUARD_SCRIPT;
}

self.onmessage = async (e) => {
  const { type, payload } = e.data;
  if (type === 'init') {
    try {
      await init();
    } catch (err) {
      self.postMessage({ type: 'error', message: "Erro ao iniciar Pyodide: " + err.message });
    }
    return;
  }

  if (type === 'run') {
    if (!pyodide) {
      self.postMessage({ type: 'error', message: "Pyodide não inicializado." });
      return;
    }

    try {
      // 1. Roda o AST guard
      const guardScript = await loadAstGuard();
      pyodide.globals.set('_code_to_validate', payload.code);
      await pyodide.runPythonAsync(guardScript);
      const isSafe = pyodide.globals.get('is_safe');
      const validationMessage = pyodide.globals.get('message');

      if (!isSafe) {
        self.postMessage({ type: 'error', message: `🚫 BLOQUEADO_PELO_SANDBOX: ${validationMessage}` });
        return;
      }

      // 2. Prepara variáveis de simulação
      const fullCode = buildSandboxedCode(payload.code);
      
      const pinDict = {};
      Object.entries(payload.pinState || {}).forEach(([k, v]) => {
        pinDict[String(k)] = Number(v) || 0;
      });

      pyodide.globals.set('_pin_state', pyodide.toPy(pinDict));
      pyodide.globals.set('_output_buffer', pyodide.toPy([]));
      pyodide.globals.set('_gpio_actions', pyodide.toPy([]));
      pyodide.globals.set('_stop_requested', false);

      self.postMessage({ type: 'status', status: 'running' });

      // 3. Executa a simulação
      await pyodide.runPythonAsync(fullCode);

      // 4. Retorna resultados
      const output = pyodide.globals.get('_output_buffer').toJs({ dict_converter: Object.fromEntries });
      const actions = pyodide.globals.get('_gpio_actions').toJs({ dict_converter: Object.fromEntries });

      self.postMessage({
        type: 'result',
        output,
        actions,
      });

    } catch (err) {
      self.postMessage({ type: 'error', message: err.message });
    }
  }

  if (type === 'inject_signal') {
    if (pyodide) {
      try {
        const setPinFn = pyodide.globals.get('_set_pin');
        if (setPinFn) {
          setPinFn(payload.pin, payload.value);
        }
      } catch {
        // Fallback direto via Python
        try {
          pyodide.runPython(`if '_pin_state' in globals(): _pin_state['${payload.pin}'] = float(${payload.value})`);
        } catch {
          // Ignore
        }
      }
    }
  }

  if (type === 'stop') {
    if (pyodide) {
      pyodide.globals.set('_stop_requested', true);
    }
  }
};
