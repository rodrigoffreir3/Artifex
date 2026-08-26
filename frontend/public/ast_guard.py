import ast
import sys

# Lista de módulos estritamente proibidos de importar
FORBIDDEN_MODULES = {
    'os', 'sys', 'subprocess', 'socket', 'pty', 'shutil', 'ctypes', 
    'multiprocessing', 'platform', 'importlib', 'requests', 'urllib',
    'http', 'asyncio', 'threading' # A thread interna é do mock, usuário não deve gerenciar threads
}

# Funções embutidas (built-ins) perigosas que estão bloqueadas
FORBIDDEN_BUILTINS = {
    'eval', 'exec', 'compile', 'open', '__import__', 'globals', 'locals', 
    'getattr', 'setattr', 'delattr', 'hasattr', 'breakpoint'
}

# Atributos mágicos/internos que podem ser usados para contornar o sandbox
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
        # Valida chamadas diretas de funções perigosas (ex: eval(...), exec(...))
        if isinstance(node.func, ast.Name):
            if node.func.id in FORBIDDEN_BUILTINS:
                self.errors.append(f"Chamada de função proibida: '{node.func.id}()'")
        
        # Valida chamadas dinâmicas como getattr(x, 'y') se o segundo argumento for conhecido e proibido
        elif isinstance(node.func, ast.Attribute):
            if node.func.attr in FORBIDDEN_BUILTINS:
                self.errors.append(f"Chamada de atributo/função proibida: '{node.func.attr}()'")

        self.generic_visit(node)

    def visit_Attribute(self, node):
        # Bloqueia acesso a atributos mágicos/internos perigosos
        if node.attr in FORBIDDEN_ATTRIBUTES:
            self.errors.append(f"Acesso a atributo interno proibido: '{node.attr}'")
        self.generic_visit(node)

    def visit_Name(self, node):
        # Adicionalmente bloqueia menções diretas de variáveis com nomes mágicos perigosos
        if node.id in FORBIDDEN_ATTRIBUTES:
            self.errors.append(f"Uso de identificador proibido: '{node.id}'")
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

if '_code_to_validate' in globals():
    is_safe, message = validate_code(_code_to_validate)
elif __name__ == '__main__':
    if len(sys.argv) < 2:
        print("Erro: Nenhum arquivo especificado para validação.")
        sys.exit(1)

    file_path = sys.argv[1]
    try:
        with open(file_path, 'r', encoding='utf-8') as f:
            code = f.read()
    except Exception as e:
        print(f"Erro ao abrir arquivo para validação: {e}")
        sys.exit(1)

    is_safe, message = validate_code(code)
    if not is_safe:
        print(f"🚫 BLOQUEADO_PELO_SANDBOX: {message}")
        sys.exit(2)
    else:
        print("✅ Código aprovado pelo AST Guard.")
        sys.exit(0)
