# SPEC-003 — Folha de Eventos: vocabulário completo

> **Status**: ✅ CONCLUÍDA
> **Evidência**: Implementado em `utils/eventCodegen.js` (condições `always`/`timer`/`analog`/`digital`, ações `digital-write`/`analog-write`/`pwm-write`/`wait-ms`/`print`), `components/EventSheet.jsx` (reordenação drag-and-drop) e validado em `tests/eventCodegen.test.js` (13 testes passando). RF-1 a RF-7 completos.
> **Prioridade**: P1
> **Branch**: `spec/003-folha-eventos-completa`
> **Princípios em foco**: P-1, P-2, P-5, P-6

## Contexto

A Folha de Eventos funciona para o caso básico, mas pinos ainda estão
parcialmente hardcoded, faltam condições `timer` e `always` livres, ação
PWM configurável, e reordenação por drag.

## Não-objetivos

- Não persiste a Folha no banco — fica em memória (P-6: sem consumidor
  real hoje pedindo persistência entre sessões; se aparecer, vira SPEC nova
  com justificativa).
- Não faz round-trip Python → Folha — sempre unidirecional.
- Não cria linguagem visual completa (sem loops aninhados, sem variáveis
  customizadas do usuário).

## Requisitos funcionais

### RF-1 — Condições

| ID | Label | Parâmetros | Python gerado |
|---|---|---|---|
| `analog` | Se analogRead(pino) OP valor | pino, op, valor | `if analogRead(P) OP V:` |
| `digital` | Se digitalRead(pino) é HIGH/LOW | pino, estado | `if digitalRead(P) == S:` |
| `timer` | A cada N ms | ms | `if (time.time()-_tN)*1000 >= N:` |
| `always` | Sempre | — | (sem if) |

### RF-2 — Ações

| ID | Label | Parâmetros | Python gerado |
|---|---|---|---|
| `digital-write` | Setar pino N para HIGH/LOW | pino, estado | `digitalWrite(P, S)` |
| `analog-write` | Setar pino N para valor | pino, valor | `analogWrite(P, V)` |
| `pwm-write` | PWM pino N valor V duty D% | pino, valor, duty | `pwmWrite(P, V, D)` |
| `wait-ms` | Aguardar N ms | ms | `time.sleep(N/1000)` |
| `print` | Imprimir mensagem | texto | `print("msg")` |

### RF-3 — Pinos sempre configuráveis (nunca hardcoded — P-8, corrige dívida atual)

Toda condição e ação que referencia pino expõe seletor. Sugestão de default
via `pinDefaults.js`, nunca valor fixo no gerador.

### RF-4 — Timer com variável independente por regra

```python
_t0 = time.time()  # uma por regra timer

while True:
    try:
        if (time.time() - _t0) * 1000 >= 500:
            digitalWrite(13, 1)
            _t0 = time.time()   # reset após execução
        time.sleep(0.05)
    except KeyboardInterrupt:
        break
```

### RF-5 — Drag para reordenar (HTML5 nativo — P-6: sem lib nova)

### RF-6 — Editor em readOnly quando Folha ativa

Quando aba "Folha de Eventos" ativa (ver SPEC-016): editor de código, se
aberto em outra aba, fica `readOnly: true` com banner explicando. Trocar
para aba "Editor" libera edição manual; próxima edição rompe vínculo com
a Folha (P-8: comportamento explícito, documentado, não surpresa).

### RF-7 — Gerador puro e testável (P-5)

`transpileEventsToPython(rules) → string`, sem side effects, importável.

## Critérios de aceitação

### CA-1 — Timer gera reset correto

```gherkin
Given regra: Timer 500ms → digitalWrite(13, 1)
When transpileEventsToPython é chamado
Then Python contém "_t0 = time.time()" no topo e após o corpo (reset)
```

### CA-2 — Duas regras timer têm variáveis independentes

```gherkin
Given regra 1 Timer 500ms e regra 2 Timer 1000ms
When transpileEventsToPython roda
Then Python usa _t0 e _t1 respectivamente, resetados independentemente
```

### CA-3 — Pino configurável (P-8: elimina hardcode remanescente)

```gherkin
Given regra: Se analogRead(12) < 500 → print("escuro")
When transpileEventsToPython roda
Then Python contém "analogRead(12)"
And NÃO contém "analogRead(11)" fixo
```

### CA-4 — Editor readOnly quando Folha ativa

```gherkin
Given aba Folha de Eventos ativa
When usuário abre aba Editor e tenta digitar
Then nenhuma tecla é registrada
And banner explica o motivo
```

### CA-5 — Drag reordena e regenera

```gherkin
Given Folha com [R1, R2, R3]
When R3 é arrastada para o topo
Then ordem vira [R3, R1, R2]
And código gerado reflete a nova ordem
```

## Plano técnico

### Modelo de dados

```ts
type Rule = { id: string; when: Condition; then: Action[] };
type Condition =
  | { kind: 'always' }
  | { kind: 'timer'; ms: number }
  | { kind: 'analog'; pin: number; op: '<'|'<='|'=='|'>='|'>'; value: number }
  | { kind: 'digital'; pin: number; state: 0 | 1 };
type Action =
  | { kind: 'digital-write'; pin: number; state: 0 | 1 }
  | { kind: 'analog-write'; pin: number; value: number }
  | { kind: 'pwm-write'; pin: number; value: number; duty: number }
  | { kind: 'wait-ms'; ms: number }
  | { kind: 'print'; message: string };
```

### Estrutura de arquivos

```
frontend/src/
  components/EventSheet.jsx     # extraído de App.jsx (pré-requisito para testar codegen isoladamente)
  components/RuleRow.jsx
  utils/eventCodegen.js         # transpileEventsToPython — puro
  utils/eventCodegen.test.js
```

## Tasks

1. `refactor(frontend): extrai EventSheet de App.jsx para components/EventSheet.jsx`
2. `feat(frontend): eventCodegen.js com modelo de dados completo`
3. `test(frontend): cobre todos os tipos de condição e ação (P-5)`
4. `feat(frontend): condições timer e always na UI`
5. `feat(frontend): pino configurável em todas condições/ações (P-8)`
6. `feat(frontend): ações pwm-write e analog-write`
7. `feat(frontend): drag-and-drop nativo para reordenar`
8. `feat(frontend): readOnly do editor quando Folha ativa, com banner`

## Validação

```bash
cd frontend && npm test    # eventCodegen.test.js — 100% dos tipos cobertos
npm run lint && npm run build

# E2E manual
# Timer 500ms liga LED, Timer 500ms desliga LED — pisca a 1Hz
# Muda pino da condição analógica — código gerado reflete
# Arrasta regra — ordem muda no código
# Aba Editor com Folha ativa — readOnly confirmado
```

## Definição de Pronto

- [ ] `eventCodegen.js` puro, testável, 100% dos tipos cobertos (P-5)
- [ ] Todos os tipos de condição e ação funcionam na UI
- [ ] Nenhum pino hardcoded no gerador (P-8)
- [ ] Timer com variáveis independentes por regra
- [ ] Drag reordena e regenera corretamente
- [ ] Editor readOnly quando Folha ativa
- [ ] `npm test`, `npm run lint` passam
- [ ] PR linkado a esta SPEC
