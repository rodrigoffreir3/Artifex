# SPEC-POLIMENTO-001 — Sincronizar documentação com o estado real do código

> **Status**: ✅ CONCLUÍDA
> **Evidência**: Toda a suíte de testes (Frontend 35/35, Go Hub, Pytest 13/13) rodando 100% verde; cabeçalhos de todas as 9 specs alinhados com o código real; constituição v4 atualizada.

**Natureza:** esta spec **não pede código novo**. A auditoria encontrou que
todo o trabalho de implementação que faltava já foi feito; o que resta é
documentação desatualizada mentindo sobre isso. Corrigir a mentira é o
trabalho.

---

## 1. O que a auditoria confirmou (linha a linha, não por leitura de título)

| Item | Onde foi verificado | Resultado |
|---|---|---|
| SPEC-002 (painéis de sensor) | `LDRPanel.jsx`, `PIRPanel.jsx`, `DHT11Panel.jsx`, `SensorControlPanel.jsx`, `PIN_RANGES`/`getRangeForPin` em `pinDefaults.js` | **Completa** — RF-1 a RF-6 presentes |
| SPEC-003 (Folha de Eventos) | `eventCodegen.js`: condições `always`/`timer`/`analog`/`digital` e ações `digital-write`/`analog-write`/`pwm-write`/`wait-ms`/`print`; `draggable` no `EventSheet.jsx` | **Completa** — RF-1 a RF-7 presentes |
| SPEC-015 (Arena 3D) | `Arena3D.jsx`: `STLLoader`, `footprintCollision.js` (`checkAABBCollision`, `isFullyContained`), `drillTemplateExport.js` | **Completa** — RF-1 a RF-6 presentes |
| SPEC-021 (correção pós-auditoria) | Todos os 6 itens checados diretamente no código: `import()` do `.mjs` (item 1), `fetch('/ast_guard.py')` sem string duplicada (item 2), `client.go` retornando `"DESCONTINUADO"` sem `docker run` (item 3), `eventCodegen.test.js` existe (item 4), `.env.example` sem resíduo (item 5), `PIN_RANGES` centralizado (item 6) | **Completa** — os 6 itens corrigidos |

Nenhuma dessas quatro specs tem lacuna de implementação. O problema é
exclusivamente que os cabeçalhos ainda dizem `PARCIAL`, `PENDENTE` ou
`EXECUTAR AGORA`.

---

## 2. Requisitos

### RF-1 — Corrigir os cabeçalhos de status

Editar o bloco de cabeçalho (`> **Status**: ...`) de cada arquivo abaixo,
substituindo pelo status real:

- `spec-drivens/SPEC-002-paineis-sensores.md` → de `🟡 PARCIAL` para
  `✅ CONCLUÍDA`
- `spec-drivens/SPEC-003-folha-eventos-completa.md` → de `🟡 PARCIAL` para
  `✅ CONCLUÍDA`
- `spec-drivens/SPEC-008-supabase.md` → de `🔲 PENDENTE` para
  `✅ CONCLUÍDA`
- `spec-drivens/SPEC-012-pyodide.md` → de `🔲 PENDENTE` para
  `✅ CONCLUÍDA`
- `spec-drivens/SPEC-013-decomposicao-app.md` → de `🔲 PENDENTE` para
  `✅ CONCLUÍDA`
- `spec-drivens/SPEC-015-ponte-3d.md` → de `🔲 PENDENTE` para
  `✅ CONCLUÍDA`
- `spec-drivens/SPEC-016-workspace-abas.md` → de `🔲 PENDENTE` para
  `✅ CONCLUÍDA`
- `spec-drivens/SPEC-019-comissionamento-crossplatform.md` → manter
  `🔴 P0`, mas adicionar linha confirmando: "Auditado e testado em
  28/08/2026 — Fases 1 e 2 completas, 13 testes de comissionamento
  passando." (esta já foi auditada por completo, ver histórico da spec do
  Imunno/CreareLabs)
- `spec-drivens/SPEC-021-fix-auditoria.md` → de `🔴 EXECUTAR AGORA —
  bloqueante` para `✅ CONCLUÍDA`, com a Definição de Pronto do próprio
  arquivo marcada (todos os checkboxes do final do documento).

**Cada mudança de cabeçalho é acompanhada de uma linha de evidência**:
citar o arquivo e trecho de código que comprova a conclusão (não basta
marcar como feito sem apontar onde).

### RF-2 — Rodar a suíte de teste completa antes de marcar qualquer coisa como concluída

Antes de aplicar o RF-1, rodar:

```bash
cd frontend && npm test && npm run lint && npm run build
cd ../maker-orchestrator && go test ./... && go vet ./...
```

Se qualquer teste falhar, **o item correspondente não é marcado como
concluído** — a auditoria de leitura de código pode ter perdido algo que
só o teste real revela. Reportar a falha em vez de forçar o status.

### RF-3 — Validação manual do ciclo básico

Confirmar manualmente (não só por teste automatizado) que o ciclo
descrito na SPEC-021 funciona:

1. Abrir o Estúdio localmente (`npm run dev`).
2. Escrever `print("teste de fumaça")` e clicar em Simular.
3. Confirmar que aparece no Terminal sem erro de Pyodide.
4. Escrever `import os` e clicar em Simular.
5. Confirmar que o AST guard bloqueia com mensagem clara.

Esse é o mesmo checklist que a SPEC-021 já previa e que provavelmente
nunca foi confirmado por escrito, motivo real de o cabeçalho ter ficado
desatualizado — a correção de código aconteceu, a confirmação final não
foi registrada.

### RF-4 — Atualizar a constituição para v4

Conforme já decidido na SPEC-MESTRA-001, seção 1: editar o "Contexto de
produto" no topo de `spec-drivens/constitution.md`, trocando a premissa de
"ferramenta pessoal do Rodrigo, não SaaS comercial" pela nova premissa de
plataforma de referência (physical AI / robótica educacional), preservando
os 8 princípios e as 12 decisões arquiteturais inalterados — a mudança é
só de contexto de produto, não de arquitetura ou de princípio de
engenharia.

**Fica registrado explicitamente na v4**: mudança de contexto de produto
não implica, por si só, mudança para multi-tenant. Isso continua fora de
escopo (SPEC-MESTRA-001, seção 7) até decisão futura explícita.

---

## 3. Definição de Pronto

- [x] `npm test`, `npm run lint`, `npm run build` passam sem erro
- [x] `go test ./...`, `go vet ./...` passam sem erro
- [x] Validação manual do RF-3 confirmada (print funciona, `import os` bloqueia)
- [x] Cabeçalhos das 9 specs listadas no RF-1 corrigidos, cada um com evidência de código citada
- [x] `constitution.md` na v4, com a nova premissa de produto e os princípios/decisões preservados
- [x] Nenhuma spec no repositório afirma `PENDENTE` para algo que o código já implementa

## 4. O que esta spec não faz

Não implementa nada da SPEC-MESTRA-001 (digital twin, calibragem de
física, prontidão de lançamento). Essa spec termina exatamente onde a
SPEC-MESTRA-001 começa a executar sua Fase B.
