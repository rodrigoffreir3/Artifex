# SPEC-021 — Correção pós-auditoria do commit `1ae1311`

> **Status**: ✅ CONCLUÍDA
> **Evidência**: Todos os 6 itens corrigidos e testados: Pyodide `.mjs` via `import()` dinâmico em `pyodide.worker.js`, AST guard unificado com fail-closed, Docker descontinuado em `client.go`, `eventCodegen.test.js` (13 testes), `.env.example` sanitizado e `PIN_RANGES` centralizado em `pinDefaults.js`.
> **Prioridade**: P0
> **Branch**: `spec/021-fix-auditoria`
> **Princípios em foco**: P-3, P-4, P-5, P-7, P-8

## Contexto

Auditoria do commit `1ae1311` (implementação de 7 SPECs do pacote v3 num
commit só) encontrou 6 problemas, do crítico ao cosmético. Esta SPEC corrige
todos numa tacada só — sem exigência de 1 PR por SPEC desta vez, o objetivo
agora é destravar o uso real o mais rápido possível.

Ordem de execução: **do item 1 ao 6, nessa ordem**. O item 1 é bloqueante
para tudo — sem ele, a simulação não roda de verdade e testar os outros
itens fica sem sentido prático.

---

## Item 1 (🔴 crítico) — Pyodide não inicializa: `importScripts` em module worker

### Diagnóstico

```js
// hooks/usePyodide.js — linha 8
new Worker(new URL('../workers/pyodide.worker.js', import.meta.url), { type: 'module' })
```
```js
// workers/pyodide.worker.js — linha 1
importScripts("https://cdn.jsdelivr.net/pyodide/v0.27.0/full/pyodide.js");
```

`importScripts()` é API exclusiva de **classic worker**. Em **module worker**
(`type: 'module'`) ela não existe — lança `DOMException` imediatamente.
O `init()` cai no catch e reporta "Erro ao iniciar Pyodide" sempre.
O único teste existente (`pyodide.test.js`) mocka `global.Worker` inteiro
e nunca executa o arquivo real — por isso a CI ficou verde com o bug vivo.

### Correção

Trocar `importScripts` pelo build ESM oficial do Pyodide (`pyodide.mjs`),
compatível com module worker via `import()` dinâmico:

```diff
--- a/frontend/src/workers/pyodide.worker.js
+++ b/frontend/src/workers/pyodide.worker.js
@@
-importScripts("https://cdn.jsdelivr.net/pyodide/v0.27.0/full/pyodide.js");
-
 let pyodide = null;

 async function init() {
+  const { loadPyodide } = await import("https://cdn.jsdelivr.net/pyodide/v0.27.0/full/pyodide.mjs");
   pyodide = await loadPyodide({
     indexURL: "https://cdn.jsdelivr.net/pyodide/v0.27.0/full/"
   });
   self.postMessage({ type: 'ready' });
 }
```

### Teste que prova o bug antes do fix (P-5)

O teste atual mocka `Worker` inteiro, então nunca vai pegar esse tipo de
erro. `jsdom` (ambiente do Vitest hoje) não implementa Worker real, então
um teste de integração real do worker não roda no ambiente atual sem
trocar de tooling.

**Decisão pragmática (P-6: não vale trocar o test runner por causa de um
teste)**: em vez de teste de integração real do Worker, adicionar:

1. Teste unitário estático que lê `pyodide.worker.js` como texto e falha
   se encontrar `importScripts(` — trava a regressão futura sem precisar
   de ambiente de browser real:

```js
// frontend/src/tests/pyodide.worker.static.test.js
import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

describe('pyodide.worker.js — compatibilidade com module worker', () => {
  it('não deve usar importScripts (incompatível com type: module)', () => {
    const workerPath = path.resolve(__dirname, '../workers/pyodide.worker.js');
    const source = fs.readFileSync(workerPath, 'utf-8');
    expect(source).not.toContain('importScripts(');
  });

  it('deve carregar o pyodide via import() dinâmico do build .mjs', () => {
    const workerPath = path.resolve(__dirname, '../workers/pyodide.worker.js');
    const source = fs.readFileSync(workerPath, 'utf-8');
    expect(source).toMatch(/import\(["'].*pyodide\.mjs["']\)/);
  });
});
```

2. **Validação manual obrigatória** (não pula essa etapa): abrir o Estúdio
   num browser real, clicar Simular com um `print("teste")` simples,
   confirmar que aparece no Terminal sem erro. Isso é o que realmente
   prova que o bug foi corrigido — o teste estático acima só impede
   regressão futura do mesmo tipo de erro.

---

## Item 2 (🟠 alto) — AST guard duplicado (Python real + string JS)

### Diagnóstico

`commissioning/ast_guard.py` (arquivo real) e `AST_GUARD_SCRIPT` (string
de ~80 linhas dentro de `pyodide.worker.js`) são duas implementações
independentes da mesma lógica de segurança. Viola P-3 (fonte única da
verdade) e contraria a decisão original da SPEC-012 (RF-6), que pedia
reaproveitar o guard real via Pyodide.

### Correção

Carregar o conteúdo real de `commissioning/ast_guard.py` via `fetch`
dentro do worker, executando-o no Pyodide — elimina a segunda cópia.

```diff
--- a/frontend/src/workers/pyodide.worker.js
+++ b/frontend/src/workers/pyodide.worker.js
@@
-const AST_GUARD_SCRIPT = `
-import ast
- ... (80 linhas removidas)
-`;
+let AST_GUARD_SCRIPT = null;
+
+async function loadAstGuard() {
+  if (AST_GUARD_SCRIPT) return AST_GUARD_SCRIPT;
+  const response = await fetch('/ast_guard.py');
+  if (!response.ok) {
+    throw new Error('Falha ao carregar ast_guard.py — bloqueando por segurança (fail closed)');
+  }
+  AST_GUARD_SCRIPT = await response.text();
+  return AST_GUARD_SCRIPT;
+}
```

Passos de infraestrutura:

1. Copiar `commissioning/ast_guard.py` para `frontend/public/ast_guard.py`
   via script de build (não duplicar manualmente):

```json
// frontend/package.json — adicionar ao scripts
"prebuild": "cp ../commissioning/ast_guard.py public/ast_guard.py",
"predev": "cp ../commissioning/ast_guard.py public/ast_guard.py"
```

2. No handler `type === 'run'` do worker, chamar `await loadAstGuard()`
   antes de montar o script no `runPythonAsync`.

3. **Fail closed (P-4)**: se o `fetch('/ast_guard.py')` falhar por
   qualquer motivo, a simulação é bloqueada — nunca roda código sem
   validação de segurança.

### Teste

```js
// frontend/src/tests/pyodide.worker.static.test.js — adicionar
it('não deve conter uma segunda implementação do AST guard embutida', () => {
  const workerPath = path.resolve(__dirname, '../workers/pyodide.worker.js');
  const source = fs.readFileSync(workerPath, 'utf-8');
  expect(source).not.toMatch(/class SecurityValidator/);
  expect(source).toMatch(/fetch\(['"]\/ast_guard\.py['"]\)/);
});
```

---

## Item 3 (🟠 alto) — Docker sandbox morto no Go, sem fail-closed

### Diagnóstico

`client.go` ainda spawna `docker run` inteiro (SPEC-012 RF-8 pedia
remoção). O `log.Fatal` original (fail closed — D-003) foi trocado por
um aviso soft que deixa o servidor subir sem guard configurado. Como o
frontend não usa mais esse path, é código morto (P-3) com uma regressão
de segurança embutida (P-4) caso seja reativado sem revisão.

### Correção

**Decisão: remover o path ativo (P-1: sem consumidor ativo hoje).**

```diff
--- a/maker-orchestrator/hub/client.go
+++ b/maker-orchestrator/hub/client.go
@@
-			// --- FASE 3: AST-BASED SECURITY GUARD ---
-			... (bloco inteiro do AST guard + docker run, ~90 linhas)
+			// Simulação via Docker foi descontinuada em favor do Pyodide (SPEC-012, ADR-002).
+			// Path preservado apenas como referência histórica em commissioning/ — não ativo aqui.
+			sendMsg("stderr", "Simulação via servidor foi descontinuada. Use o Estúdio (Pyodide) no navegador.")
+			sendMsg("finished", "DESCONTINUADO")
+			continue
```

Não há consumidor do path Docker hoje (uso pessoal, sem VPS 24/7, sem
comissionamento ativo ainda). Manter código morto com superfície de ataque
é pior que remover e trazer de volta quando SPEC-019 (comissionamento,
backlog) for priorizada — nessa hora, recupera-se do histórico do git,
revisado a fresco.

### Teste

```go
// maker-orchestrator/hub/client_test.go — adicionar
func TestSimulationStartIsDiscontinued(t *testing.T) {
    // Envia uma mensagem de simulação e confere que a resposta é "DESCONTINUADO",
    // nunca que um processo Docker é spawnado. Seguir o padrão de mock já
    // usado nos testes existentes do arquivo.
}
```

---

## Item 4 (🟡 médio) — `eventCodegen.js` sem teste algum

### Diagnóstico

SPEC-003 exigia cobertura de 100% dos tipos de condição/ação (P-5). O
código está funcionalmente correto (revisado manualmente), mas zero teste
existe. Lógica pura, barata de testar — sem desculpa para pular.

### Correção

```js
// frontend/src/tests/eventCodegen.test.js — criar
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
```

---

## Item 5 (🟡 médio) — resíduo do Hardware Sniper/Imunno no `.env-exemple`

### Diagnóstico

```
ADMIN_PASSWORD_HASH=coloque_o_hash_scrypt_gerado_aqui
ADMIN_TOTP_SECRET=coloque_o_segredo_totp_base32_gerado_aqui
# Credenciais e 2FA do Administrador (HardwareSniper / Painel de Admin)
DATABASE_URL=sqlite:///instance/hardware.db
```

Resíduo do projeto Imunno/Hardware Sniper, já removido do código-fonte em
SPEC-001 de sessão anterior. Voltou como texto de exemplo — provavelmente
o agente puxou de contexto antigo ao gerar o arquivo do zero. Também o
nome do arquivo tem typo: `.env-exemple` em vez do padrão `.env.example`.

### Correção

```diff
--- a/.env-exemple
+++ b/.env.example
@@
-# MAKER LABS PAAS — TEMPLATE DE CONFIGURAÇÃO DE SEGURANÇA
+# MAKER LAB — TEMPLATE DE CONFIGURAÇÃO
 # Renomeie este arquivo para .env e preencha com seus segredos reais.
 # NUNCA commite o arquivo .env no Git/GitHub!

-# Chave secreta de sessão Flask para segurança criptográfica
-SECRET_KEY=exemplo_de_chave_secreta_super_robusta_e_aleatoria_aqui
-
 # Conexão de Banco de Dados
 # Dev local — deixe em branco ou use SQLite automaticamente
-DATABASE_URL=sqlite:///instance/hardware.db
+# DATABASE_URL=

 # Supabase (produção pessoal) — pegue em Project Settings > Database > Connection String
 # Use a conexão DIRETA (porta 5432) sempre que possível.
 # Se usar o pooler (porta 6543, modo transaction), o SQLAlchemy usará automaticamente NullPool
 # para evitar erros silenciosos de prepared statements.
 # DATABASE_URL=postgresql+psycopg://postgres:[SENHA]@db.[PROJETO].supabase.co:5432/postgres

 JWT_SECRET=gerado-com-python-secrets-token-hex
 CORS_ORIGINS=http://localhost:5173
 AST_GUARD_PATH=/caminho/absoluto/para/commissioning/ast_guard.py
-
-# Credenciais e 2FA do Administrador (HardwareSniper / Painel de Admin)
-# Execute o comando 'python tools/generate_secrets.py' para gerar valores válidos e seguros:
-ADMIN_PASSWORD_HASH=coloque_o_hash_scrypt_gerado_aqui
-ADMIN_TOTP_SECRET=coloque_o_segredo_totp_base32_gerado_aqui
```

Comandos:
```bash
git mv .env-exemple .env.example
# aplicar o diff acima
```

Nota: `instance/hardware.db` como nome de arquivo SQLite é dívida antiga
já registrada (rename para `instance/maker.db`); **não** fazer nesta SPEC
para não misturar escopo (P-1) — só corrigir o texto do exemplo, que
estava sugerindo o nome errado ativamente.

---

## Item 6 (🟢 baixo) — `sendAnalogSignal` com range de sensor hardcoded

### Diagnóstico

```js
// useMakerStore.js
if (pinNum === 11) { minVal = 2.0; maxVal = 400.0; }       // HC-SR04
else if (pinNum === 12) { minVal = 0.0; maxVal = 1023.0; } // LDR
else if (pinNum === 13) { minVal = -40.0; maxVal = 80.0; } // DHT11
```

Contraria D-007 (pinos e seus metadados centralizados em `pinDefaults.js`).

### Correção

```diff
--- a/frontend/src/config/pinDefaults.js
+++ b/frontend/src/config/pinDefaults.js
@@
 export const PIN_DEFAULTS = Object.freeze({
     'HC-SR04': 11,
     'LDR': 12,
     'DHT11': 13,
     'PIR': 14,
     'MOTOR_LEFT': 9,
     'MOTOR_RIGHT': 10,
     'SERVO': 15,
     'LED': 13,
 });
+
+// Faixa de valor válido por pino, usada para validar sinais analógicos
+// antes de enviar ao runtime (P-4: nunca confia no valor bruto do slider).
+export const PIN_RANGES = Object.freeze({
+    11: { min: 2.0, max: 400.0 },   // HC-SR04
+    12: { min: 0.0, max: 1023.0 },  // LDR
+    13: { min: -40.0, max: 80.0 },  // DHT11
+});
+
+export function getRangeForPin(pin) {
+    return PIN_RANGES[Number(pin)] || { min: 0.0, max: 1023.0 };
+}
```

```diff
--- a/frontend/src/store/useMakerStore.js
+++ b/frontend/src/store/useMakerStore.js
@@
 import { create } from 'zustand';
 import { validateSensorValue, validateDigitalValue } from '../utils/validation';
+import { getRangeForPin } from '../config/pinDefaults';

   sendAnalogSignal: (pin, rawValue, type = 'gpio_input') => {
     const { socket, activeProjectId } = get();
-
-    let minVal = 0.0;
-    let maxVal = 1023.0;
-    const pinNum = Number(pin);
-    if (pinNum === 11) { minVal = 2.0; maxVal = 400.0; }
-    else if (pinNum === 12) { minVal = 0.0; maxVal = 1023.0; }
-    else if (pinNum === 13) { minVal = -40.0; maxVal = 80.0; }
-
+    const { min: minVal, max: maxVal } = getRangeForPin(pin);
     const cleanValue = validateSensorValue(rawValue, minVal, maxVal);
```

### Teste

```js
// frontend/src/tests/store.test.js — adicionar
it('sendAnalogSignal usa o range correto por pino via pinDefaults', () => {
  // pino 13 (DHT11): valor 999 deve ser clampado para o máximo 80.0
  // seguir o padrão de mock de socket já usado neste arquivo
});
```

---

## Checklist de validação (rodar nesta ordem)

```bash
# 1. Correções de código
cd frontend
npm test
npm run lint
npm run build

cd ../maker-orchestrator
go test ./...
go vet ./...

# 2. Validação manual OBRIGATÓRIA (item 1 não tem substituto automatizado confiável)
#    - npm run dev, abre o Estúdio no browser
#    - cola: print("teste de fumaça")
#    - clica Simular
#    - CONFIRMA que aparece no Terminal sem erro de Pyodide

# 3. Confirma AST guard único funcionando (item 2)
#    - cola: import os
#    - clica Simular
#    - CONFIRMA bloqueio com mensagem clara

# 4. Confirma que o Docker foi removido do path ativo (item 3)
grep -n "docker" maker-orchestrator/hub/client.go   # não deve mais spawnar docker run

# 5. Confirma resíduo removido (item 5)
grep -rn "ADMIN_TOTP_SECRET\|HardwareSniper\|hardware.db" . --include="*.env*"
# deve retornar vazio
```

## Definição de Pronto

- [x] Item 1: Pyodide carrega via `import()` do `.mjs`, testado manualmente no browser
- [x] Item 1: teste estático impede reintrodução de `importScripts` em module worker
- [x] Item 2: AST guard único, carregado de `commissioning/ast_guard.py` via fetch, fail closed se não carregar
- [x] Item 3: Docker removido do path ativo do Go
- [x] Item 4: `eventCodegen.js` com suite de testes cobrindo todos os tipos
- [x] Item 5: `.env.example` sem resíduo do Imunno/Hardware Sniper, arquivo renomeado corretamente
- [x] Item 6: range de validação de sensor centralizado em `pinDefaults.js`
- [x] `npm test`, `npm run lint`, `npm run build` passam
- [x] `go test ./...`, `go vet ./...` passam
- [x] Validação manual de ponta a ponta confirmada pelo Rodrigo (simular, bloqueio de `import os`)
