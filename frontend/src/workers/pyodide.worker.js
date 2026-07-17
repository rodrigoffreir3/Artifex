importScripts("https://cdn.jsdelivr.net/pyodide/v0.27.0/full/pyodide.js");

let pyodide = null;

async function init() {
  pyodide = await loadPyodide({
    indexURL: "https://cdn.jsdelivr.net/pyodide/v0.27.0/full/"
  });
  self.postMessage({ type: 'ready' });
}

function buildSandboxedCode(userCode) {
  const prefix = `
import time as _time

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
    BCM = 11; OUT = 0; IN = 1; HIGH = 1; LOW = 0
    def setmode(self, *a): pass
    def setup(self, *a): pass
    def setwarnings(self, *a): pass
    def output(self, pin, val): digitalWrite(pin, val)
    def input(self, pin): return digitalRead(pin)
    def cleanup(self, *a): pass

GPIO = _GPIO()

class _print:
    def __call__(self, *args, **kwargs):
        if len(_output_buffer) >= 1000:
            return
        _output_buffer.append(' '.join(str(a) for a in args))

print = _print()

_MAX_SLEEP_ITER = 6000

def _sleep_impl(seconds):
    import js
    # Envia atualizações em tempo real para a UI principal se houver logs ou ações
    if len(_output_buffer) > 0 or len(_gpio_actions) > 0:
        js.postMessage(js.Object.fromEntries([
            ('type', 'realtime_update'),
            ('output', js.to_js(_output_buffer)),
            ('actions', js.to_js(_gpio_actions))
        ]))
        _output_buffer.clear()
        _gpio_actions.clear()

    deadline = _time.monotonic() + seconds
    iterations = 0
    while _time.monotonic() < deadline:
        if _stop_requested:
            raise SystemExit("Simulação interrompida pelo usuário")
        iterations += 1
        if iterations > _MAX_SLEEP_ITER:
            raise TimeoutError("Limite de execução excedido (60s)")
        _time.sleep(0.01)

_time.sleep = _sleep_impl
`;
  return prefix + "\n" + userCode;
}

const AST_GUARD_SCRIPT = `
import ast

FORBIDDEN_MODULES = {
    'os', 'sys', 'subprocess', 'socket', 'pty', 'shutil', 'ctypes', 
    'multiprocessing', 'platform', 'importlib', 'requests', 'urllib',
    'http', 'asyncio', 'threading'
}

FORBIDDEN_BUILTINS = {
    'eval', 'exec', 'compile', 'open', '__import__', 'globals', 'locals', 
    'getattr', 'setattr', 'delattr', 'hasattr', 'breakpoint'
}

FORBIDDEN_ATTRIBUTES = {
    '__subclasses__', '__builtins__', '__globals__', '__code__', 
    'func_code', 'co_code', 'gi_code', 'func_globals', 'co_consts'
}

class SecurityValidator(ast.NodeVisitor):
    def __init__(self):
        self.errors = []

    def visit_Import(self, node):
        for alias in node.names:
            base_module = alias.name.split('.')[0]
            if base_module in FORBIDDEN_MODULES:
                self.errors.append(f"Módulo proibido importado: '{alias.name}'")
        self.generic_visit(node)

    def visit_ImportFrom(self, node):
        if node.module:
            base_module = node.module.split('.')[0]
            if base_module in FORBIDDEN_MODULES:
                self.errors.append(f"Módulo proibido importado: '{node.module}'")
        for alias in node.names:
            if alias.name in FORBIDDEN_MODULES:
                self.errors.append(f"Componente de módulo proibido importado: '{alias.name}'")
        self.generic_visit(node)

    def visit_Call(self, node):
        if isinstance(node.func, ast.Name):
            if node.func.id in FORBIDDEN_BUILTINS:
                self.errors.append(f"Chamada de função proibida: '{node.func.id}()'")
        elif isinstance(node.func, ast.Attribute):
            if node.func.attr in FORBIDDEN_BUILTINS:
                self.errors.append(f"Chamada de atributo/função proibida: '{node.func.attr}()'")
        self.generic_visit(node)

    def visit_Attribute(self, node):
        if node.attr in FORBIDDEN_ATTRIBUTES:
            self.errors.append(f"Acesso a atributo interno proibido: '{node.attr}'")
        self.generic_visit(node)

    def visit_Name(self, node):
        if node.id in FORBIDDEN_ATTRIBUTES:
            self.errors.append(f"Uso de identificador proibido: '{node.id}'")
        self.generic_visit(node)

    def visit_While(self, node):
        has_sleep = False
        for body_node in ast.walk(node):
            if isinstance(body_node, ast.Call):
                if isinstance(body_node.func, ast.Attribute):
                    if body_node.func.attr == 'sleep':
                        has_sleep = True
                elif isinstance(body_node.func, ast.Name):
                    if body_node.func.id == 'sleep':
                        has_sleep = True
        
        if not has_sleep:
            self.errors.append("Loop 'while' detectado sem chamada para 'time.sleep()'. Para evitar travamento, adicione sleep.")
        self.generic_visit(node)

def validate_code(code_str):
    try:
        tree = ast.parse(code_str)
    except SyntaxError as e:
        return False, f"Erro de Sintaxe no código: {e.msg} na linha {e.lineno}"

    validator = SecurityValidator()
    validator.visit(tree)

    if validator.errors:
        return False, "; ".join(validator.errors)
    return True, "Código limpo."

is_safe, message = validate_code(_code_to_validate)
`;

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
      pyodide.globals.set('_code_to_validate', payload.code);
      await pyodide.runPythonAsync(AST_GUARD_SCRIPT);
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
        pinDict[k] = v;
      });

      pyodide.globals.set('_pin_state', pyodide.toPy(pinDict));
      pyodide.globals.set('_output_buffer', pyodide.toPy([]));
      pyodide.globals.set('_gpio_actions', pyodide.toPy([]));
      pyodide.globals.set('_stop_requested', false);

      self.postMessage({ type: 'status', status: 'running' });

      // 3. Executa a simulação
      await pyodide.runPythonAsync(fullCode);

      // 4. Retorna resultados
      const output = pyodide.globals.get('_output_buffer').toJs();
      const actions = pyodide.globals.get('_gpio_actions').toJs();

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
      const pinState = pyodide.globals.get('_pin_state');
      if (pinState) {
        pinState.set(String(payload.pin), payload.value);
      }
    }
  }

  if (type === 'stop') {
    if (pyodide) {
      pyodide.globals.set('_stop_requested', true);
    }
  }
};
