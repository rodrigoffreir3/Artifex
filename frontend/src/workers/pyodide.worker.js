let pyodide = null;

async function init() {
  const { loadPyodide } = await import("https://cdn.jsdelivr.net/pyodide/v0.27.0/full/pyodide.mjs");
  pyodide = await loadPyodide({
    indexURL: "https://cdn.jsdelivr.net/pyodide/v0.27.0/full/"
  });
  self.postMessage({ type: 'ready' });
}

function buildSandboxedCode() {
  const prefix = `
import time as _time
import sys as _sys
import types as _types
import asyncio as _asyncio
import ast as _ast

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

async def _async_sleep(seconds):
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

    if _stop_requested:
        raise SystemExit("Simulação interrompida pelo usuário")

    await _asyncio.sleep(max(0.005, float(seconds)))

    if _stop_requested:
        raise SystemExit("Simulação interrompida pelo usuário")
`;
  return prefix;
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
      const pinDict = {};
      Object.entries(payload.pinState || {}).forEach(([k, v]) => {
        pinDict[String(k)] = Number(v) || 0;
      });

      pyodide.globals.set('_pin_state', pyodide.toPy(pinDict));
      pyodide.globals.set('_output_buffer', pyodide.toPy([]));
      pyodide.globals.set('_gpio_actions', pyodide.toPy([]));
      pyodide.globals.set('_stop_requested', false);

      // 3. Transforma time.sleep(...) para await _async_sleep(...) cooperativo
      pyodide.globals.set('_user_code_raw', payload.code);
      await pyodide.runPythonAsync(`
import ast as _ast
class _SleepTransformer(_ast.NodeTransformer):
    def visit_Call(self, node):
        self.generic_visit(node)
        if isinstance(node.func, _ast.Attribute) and node.func.attr == 'sleep':
            return _ast.Await(value=_ast.Call(func=_ast.Name(id='_async_sleep', ctx=_ast.Load()), args=node.args, keywords=node.keywords))
        return node

try:
    _tree = _ast.parse(_user_code_raw)
    _transformed = _SleepTransformer().visit(_tree)
    _ast.fix_missing_locations(_transformed)
    _user_code_transformed = _ast.unparse(_transformed)
except Exception:
    _user_code_transformed = _user_code_raw
`);
      const transformedCode = pyodide.globals.get('_user_code_transformed');
      const fullCode = buildSandboxedCode() + "\n" + transformedCode;

      self.postMessage({ type: 'status', status: 'running' });

      // 4. Executa a simulação assíncrona cooperativa
      await pyodide.runPythonAsync(fullCode);

      // 5. Retorna resultados finais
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
        } else {
          pyodide.runPython(`if '_pin_state' in globals(): _pin_state['${payload.pin}'] = float(${payload.value})`);
        }
      } catch {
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
