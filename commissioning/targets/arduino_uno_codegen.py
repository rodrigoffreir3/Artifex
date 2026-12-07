"""
Transpilador Artifex -> Arduino Uno R3 (C++ / Sketch .ino).

Converte o subconjunto educacional de Python usado no Artifex (Folha de Eventos
e Editor Monaco) para um sketch Arduino (.ino) compilável via Arduino IDE ou
arduino-cli (FQBN: arduino:avr:uno).

Fail-closed (P-4 / P-7): construções Python não suportadas em C++ embarcado
levantam ValueError explícito em vez de gerar código inválido silenciosamente.
"""

import ast
import json
from typing import Dict, List, Optional, Tuple


ARDUINO_RUNTIME_HEADER = """// Sketch autogerado pelo Artifex — Alvo: Arduino Uno R3 (ATmega328P)
// Compile e grave com Arduino IDE ou arduino-cli (FQBN: arduino:avr:uno).
#include <Arduino.h>
#include <math.h>

// Mapeamento de pinos analógicos do simulador Artifex para entradas A0..A5 do Uno
static int _artifexMapAnalogPin(int pin) {
  switch (pin) {
    case 0: return A0;
    case 1: return A1;
    case 2: return A2;
    case 3: return A3;
    case 4: return A4;
    case 5: return A5;
    case 11: return A0;  // Sensor HC-SR04 / analógico padrão do simulador -> A0
    case 12: return A1;  // LDR padrão do simulador -> A1
    case 13: return A2;  // DHT11 / sensor auxiliar -> A2
    default: return pin;
  }
}

static void artifexDigitalWrite(int pin, int value) {
  pinMode(pin, OUTPUT);
  digitalWrite(pin, value ? HIGH : LOW);
}

static int artifexDigitalRead(int pin) {
  pinMode(pin, INPUT);
  return digitalRead(pin);
}

static double artifexAnalogRead(int pin) {
  return (double)analogRead(_artifexMapAnalogPin(pin));
}

static void artifexAnalogWrite(int pin, double value) {
  pinMode(pin, OUTPUT);
  int clamped = (int)value;
  if (clamped < 0) clamped = 0;
  if (clamped > 255) clamped = 255;
  analogWrite(pin, clamped);
}

static void artifexPwmWrite(int pin, double value, double duty = 50.0) {
  (void)duty;
  artifexAnalogWrite(pin, value);
}

static double artifexSeconds() {
  return (double)millis() / 1000.0;
}

static void artifexDelaySeconds(double seconds) {
  if (seconds <= 0.0) return;
  delay((unsigned long)(seconds * 1000.0));
}
"""

_BINOP_MAP = {
    ast.Add: "+",
    ast.Sub: "-",
    ast.Mult: "*",
    ast.Div: "/",
    ast.Mod: "%",
}

_CMPOP_MAP = {
    ast.Eq: "==",
    ast.NotEq: "!=",
    ast.Lt: "<",
    ast.LtE: "<=",
    ast.Gt: ">",
    ast.GtE: ">=",
}

_GPIO_CONSTANTS = {
    "HIGH": "1",
    "LOW": "0",
    "OUT": "1",
    "IN": "0",
    "BCM": "11",
    "BOARD": "10",
}


class _ArduinoCodegen:
    def __init__(self) -> None:
        self.global_vars: Dict[str, str] = {}
        self.setup_lines: List[str] = []
        self.loop_lines: List[str] = []

    def generate(self, user_code: str) -> str:
        try:
            tree = ast.parse(user_code)
        except SyntaxError as exc:
            raise ValueError(f"Erro de sintaxe Python: {exc.msg} (linha {exc.lineno})") from exc

        main_loop_found = False
        for stmt in tree.body:
            if not main_loop_found and self._is_infinite_while(stmt):
                main_loop_found = True
                self._emit_block(stmt.body, self.loop_lines, indent=1, scope=dict(self.global_vars))
                continue

            if main_loop_found:
                raise ValueError(
                    "Código após 'while True:' não é suportado no Arduino Uno "
                    "(coloque inicializações antes do loop principal)."
                )

            self._emit_top_level(stmt)

        parts = [ARDUINO_RUNTIME_HEADER]

        if self.global_vars:
            parts.append("// Variáveis globais")
            for name, ctype in self.global_vars.items():
                default_val = '""' if ctype == "const char*" else ("false" if ctype == "bool" else "0")
                parts.append(f"{ctype} {name} = {default_val};")
            parts.append("")

        parts.append("void setup() {")
        parts.append("  Serial.begin(9600);")
        parts.extend(self.setup_lines)
        parts.append("}")
        parts.append("")
        parts.append("void loop() {")
        parts.extend(self.loop_lines)
        parts.append("}")
        parts.append("")

        return "\n".join(parts)

    def _is_infinite_while(self, node: ast.AST) -> bool:
        return (
            isinstance(node, ast.While)
            and isinstance(node.test, ast.Constant)
            and node.test.value is True
        )

    def _infer_type(self, expr: ast.AST) -> str:
        if isinstance(expr, ast.Constant):
            if isinstance(expr.value, bool):
                return "bool"
            if isinstance(expr.value, str):
                return "const char*"
            if isinstance(expr.value, (int, float)):
                return "double"
        if isinstance(expr, (ast.Compare, ast.BoolOp)):
            return "bool"
        return "double"

    def _emit_top_level(self, stmt: ast.AST) -> None:
        if isinstance(stmt, (ast.Import, ast.ImportFrom)):
            return
        if isinstance(stmt, ast.Assign):
            if len(stmt.targets) != 1 or not isinstance(stmt.targets[0], ast.Name):
                raise ValueError("Atribuição múltipla ou desempacotamento não é suportado no Arduino Uno.")
            name = stmt.targets[0].id
            ctype = self._infer_type(stmt.value)
            if name not in self.global_vars:
                self.global_vars[name] = ctype
            val_expr = self._expr(stmt.value)
            self.setup_lines.append(f"  {name} = {val_expr};")
            return
        self._emit_stmt(stmt, self.setup_lines, indent=1, scope=self.global_vars)

    def _emit_block(
        self,
        stmts: List[ast.stmt],
        out: List[str],
        indent: int,
        scope: Dict[str, str],
    ) -> None:
        for stmt in stmts:
            self._emit_stmt(stmt, out, indent, scope)

    def _emit_stmt(
        self,
        stmt: ast.AST,
        out: List[str],
        indent: int,
        scope: Dict[str, str],
    ) -> None:
        pad = "  " * indent

        if isinstance(stmt, (ast.Import, ast.ImportFrom, ast.Pass)):
            return

        if isinstance(stmt, ast.Break):
            out.append(f"{pad}break;")
            return

        if isinstance(stmt, ast.Continue):
            out.append(f"{pad}continue;")
            return

        if isinstance(stmt, ast.Try):
            # Suporta o padrão try: ... except KeyboardInterrupt: break gerado pela Folha de Eventos
            self._emit_block(stmt.body, out, indent, scope)
            return

        if isinstance(stmt, ast.Assign):
            if len(stmt.targets) != 1 or not isinstance(stmt.targets[0], ast.Name):
                raise ValueError("Atribuição múltipla ou em atributo não é suportada no Arduino Uno.")
            name = stmt.targets[0].id
            val_expr = self._expr(stmt.value)
            if name in scope:
                out.append(f"{pad}{name} = {val_expr};")
            else:
                ctype = self._infer_type(stmt.value)
                scope[name] = ctype
                out.append(f"{pad}{ctype} {name} = {val_expr};")
            return

        if isinstance(stmt, ast.AugAssign):
            if not isinstance(stmt.target, ast.Name):
                raise ValueError("Atribuição composta só é suportada em variáveis simples no Arduino Uno.")
            op = _BINOP_MAP.get(type(stmt.op))
            if not op:
                raise ValueError(f"Operador composto não suportado no Arduino Uno: {type(stmt.op).__name__}")
            out.append(f"{pad}{stmt.target.id} {op}= {self._expr(stmt.value)};")
            return

        if isinstance(stmt, ast.Expr):
            rendered = self._emit_expr_stmt(stmt.value, pad)
            if rendered:
                out.extend(rendered)
            return

        if isinstance(stmt, ast.If):
            out.append(f"{pad}if ({self._expr(stmt.test)}) {{")
            self._emit_block(stmt.body, out, indent + 1, dict(scope))
            if stmt.orelse:
                if len(stmt.orelse) == 1 and isinstance(stmt.orelse[0], ast.If):
                    elif_lines: List[str] = []
                    self._emit_stmt(stmt.orelse[0], elif_lines, indent, dict(scope))
                    first = elif_lines[0].lstrip()
                    out.append(f"{pad}}} else {first}")
                    out.extend(elif_lines[1:])
                    return
                out.append(f"{pad}}} else {{")
                self._emit_block(stmt.orelse, out, indent + 1, dict(scope))
            out.append(f"{pad}}}")
            return

        if isinstance(stmt, ast.While):
            out.append(f"{pad}while ({self._expr(stmt.test)}) {{")
            self._emit_block(stmt.body, out, indent + 1, dict(scope))
            out.append(f"{pad}}}")
            return

        if isinstance(stmt, ast.For):
            self._emit_for(stmt, out, indent, scope)
            return

        raise ValueError(
            f"Construção Python não suportada na transpilação para Arduino Uno: {type(stmt).__name__}"
        )

    def _emit_for(
        self,
        stmt: ast.For,
        out: List[str],
        indent: int,
        scope: Dict[str, str],
    ) -> None:
        pad = "  " * indent
        if not isinstance(stmt.target, ast.Name):
            raise ValueError("Laço 'for' deve usar variável simples no Arduino Uno.")
        if not (
            isinstance(stmt.iter, ast.Call)
            and isinstance(stmt.iter.func, ast.Name)
            and stmt.iter.func.id == "range"
            and 1 <= len(stmt.iter.args) <= 3
        ):
            raise ValueError("Laço 'for' no Arduino Uno suporta apenas range(fim) ou range(inicio, fim[, passo]).")

        var = stmt.target.id
        args = [self._expr(a) for a in stmt.iter.args]
        if len(args) == 1:
            start, stop, step = "0", args[0], "1"
        elif len(args) == 2:
            start, stop, step = args[0], args[1], "1"
        else:
            start, stop, step = args[0], args[1], args[2]

        inner_scope = dict(scope)
        inner_scope[var] = "int"
        out.append(f"{pad}for (int {var} = (int)({start}); {var} < (int)({stop}); {var} += (int)({step})) {{")
        self._emit_block(stmt.body, out, indent + 1, inner_scope)
        out.append(f"{pad}}}")

    def _emit_expr_stmt(self, value: ast.AST, pad: str) -> List[str]:
        if isinstance(value, ast.Call):
            fn_name = self._call_name(value.func)
            if fn_name in ("GPIO.setmode", "GPIO.setup", "GPIO.setwarnings", "GPIO.cleanup"):
                return []
            if fn_name == "print":
                return self._emit_print(value.args, pad)
        return [f"{pad}{self._expr(value)};"]

    def _emit_print(self, args: List[ast.expr], pad: str) -> List[str]:
        if not args:
            return [f'{pad}Serial.println("");']
        lines = []
        for idx, arg in enumerate(args):
            rendered = self._expr(arg)
            if idx < len(args) - 1:
                lines.append(f"{pad}Serial.print({rendered});")
                lines.append(f'{pad}Serial.print(" ");')
            else:
                lines.append(f"{pad}Serial.println({rendered});")
        return lines

    def _call_name(self, func: ast.AST) -> str:
        if isinstance(func, ast.Name):
            return func.id
        if isinstance(func, ast.Attribute) and isinstance(func.value, ast.Name):
            return f"{func.value.id}.{func.attr}"
        raise ValueError("Chamada de função dinâmica não é suportada no Arduino Uno.")

    def _expr(self, node: ast.AST) -> str:
        if isinstance(node, ast.Constant):
            if isinstance(node.value, bool):
                return "true" if node.value else "false"
            if isinstance(node.value, str):
                return json.dumps(node.value, ensure_ascii=False)
            if isinstance(node.value, (int, float)):
                return repr(node.value)
            raise ValueError(f"Constante não suportada no Arduino Uno: {type(node.value).__name__}")

        if isinstance(node, ast.Name):
            return node.id

        if isinstance(node, ast.Attribute) and isinstance(node.value, ast.Name):
            if node.value.id == "GPIO" and node.attr in _GPIO_CONSTANTS:
                return _GPIO_CONSTANTS[node.attr]
            raise ValueError(f"Atributo não suportado no Arduino Uno: {node.value.id}.{node.attr}")

        if isinstance(node, ast.UnaryOp):
            if isinstance(node.op, ast.Not):
                return f"(!({self._expr(node.operand)}))"
            if isinstance(node.op, ast.USub):
                return f"(-({self._expr(node.operand)}))"
            if isinstance(node.op, ast.UAdd):
                return f"(+({self._expr(node.operand)}))"
            raise ValueError(f"Operador unário não suportado: {type(node.op).__name__}")

        if isinstance(node, ast.BinOp):
            if isinstance(node.op, ast.FloorDiv):
                return f"floor((double)({self._expr(node.left)}) / (double)({self._expr(node.right)}))"
            if isinstance(node.op, ast.Pow):
                return f"pow({self._expr(node.left)}, {self._expr(node.right)})"
            op = _BINOP_MAP.get(type(node.op))
            if not op:
                raise ValueError(f"Operador binário não suportado no Arduino Uno: {type(node.op).__name__}")
            return f"({self._expr(node.left)} {op} {self._expr(node.right)})"

        if isinstance(node, ast.BoolOp):
            op = " && " if isinstance(node.op, ast.And) else " || "
            return "(" + op.join(self._expr(v) for v in node.values) + ")"

        if isinstance(node, ast.Compare):
            parts = []
            left = self._expr(node.left)
            for op_node, comp in zip(node.ops, node.comparators):
                op = _CMPOP_MAP.get(type(op_node))
                if not op:
                    raise ValueError(f"Comparação não suportada no Arduino Uno: {type(op_node).__name__}")
                right = self._expr(comp)
                parts.append(f"({left} {op} {right})")
                left = right
            return " && ".join(parts)

        if isinstance(node, ast.Call):
            return self._emit_call(node)

        raise ValueError(f"Expressão Python não suportada no Arduino Uno: {type(node).__name__}")

    def _emit_call(self, call: ast.Call) -> str:
        fn_name = self._call_name(call.func)
        args = [self._expr(a) for a in call.args]

        if fn_name in ("digitalWrite", "GPIO.output"):
            self._require_args(fn_name, args, 2)
            return f"artifexDigitalWrite((int)({args[0]}), (int)({args[1]}))"

        if fn_name in ("digitalRead", "GPIO.input"):
            self._require_args(fn_name, args, 1)
            return f"artifexDigitalRead((int)({args[0]}))"

        if fn_name == "analogRead":
            self._require_args(fn_name, args, 1)
            return f"artifexAnalogRead((int)({args[0]}))"

        if fn_name == "analogWrite":
            self._require_args(fn_name, args, 2)
            return f"artifexAnalogWrite((int)({args[0]}), {args[1]})"

        if fn_name == "pwmWrite":
            if len(args) not in (2, 3):
                raise ValueError("pwmWrite espera 2 ou 3 argumentos.")
            if len(args) == 2:
                return f"artifexPwmWrite((int)({args[0]}), {args[1]})"
            return f"artifexPwmWrite((int)({args[0]}), {args[1]}, {args[2]})"

        if fn_name == "time.sleep":
            self._require_args(fn_name, args, 1)
            return f"artifexDelaySeconds({args[0]})"

        if fn_name == "time.time":
            self._require_args(fn_name, args, 0)
            return "artifexSeconds()"

        if fn_name == "abs":
            self._require_args(fn_name, args, 1)
            return f"fabs({args[0]})"

        if fn_name == "int":
            self._require_args(fn_name, args, 1)
            return f"((int)({args[0]}))"

        if fn_name == "float":
            self._require_args(fn_name, args, 1)
            return f"((double)({args[0]}))"

        if fn_name == "round":
            self._require_args(fn_name, args, 1)
            return f"round({args[0]})"

        if fn_name in ("min", "max"):
            self._require_args(fn_name, args, 2)
            return f"{fn_name}({args[0]}, {args[1]})"

        if fn_name in ("math.sin", "math.cos", "math.sqrt"):
            self._require_args(fn_name, args, 1)
            c_fn = fn_name.split(".", 1)[1]
            return f"{c_fn}({args[0]})"

        raise ValueError(f"Função '{fn_name}' não suportada na transpilação para Arduino Uno.")

    def _require_args(self, fn_name: str, args: List[str], expected: int) -> None:
        if len(args) != expected:
            raise ValueError(f"{fn_name} espera {expected} argumento(s), recebeu {len(args)}.")


def transpile_to_arduino_uno(user_code: str) -> str:
    """Transpila código Python validado do Artifex para sketch Arduino Uno (.ino)."""
    return _ArduinoCodegen().generate(user_code)
