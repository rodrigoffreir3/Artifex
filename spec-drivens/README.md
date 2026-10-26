# Artifex — Spec Pack v3

Contexto: ferramenta **pessoal** do Rodrigo (uso próprio, não comercial por
enquanto). Foco real: peças de robótica para impressão 3D (Bambu Lab A1) +
programação/simulação de eletrônica + validação dimensional antes de imprimir.

Repositório: https://github.com/rodrigoffreir3/Maker-Lab-PaaS
Commit-base desta análise: `cc51ea4`

## Os 8 princípios (resumo — texto completo em `constitution.md`)

| # | Princípio |
|---|---|
| P-1 | Simplicidade de código |
| P-2 | Legibilidade de código |
| P-3 | Manutenibilidade de código |
| P-4 | Segurança zero trust |
| P-5 | Testes sempre (implementação e correção) |
| P-6 | Complexidade justificada (simples primeiro, sempre) |
| P-7 | Bugs alertam, nunca silenciam |
| P-8 | Não quebrar o que já existe |

São vinculantes. "Viola P-4" é motivo suficiente para rejeitar um PR.

## Status das SPECs

| SPEC | Título | Status | Prioridade |
|---|---|---|---|
| SPEC-002 | Painéis de sensores (LDR/DHT11/PIR) | 🟡 parcial | P1 |
| SPEC-003 | Folha de Eventos completa | 🟡 parcial | P1 |
| SPEC-008 | Banco Supabase (Postgres free tier) | 🔲 pendente | P1 |
| SPEC-012 | Sandbox → Pyodide (custo zero) | 🔲 pendente | P1 |
| SPEC-013 | Decomposição do App.jsx | 🔲 pendente | P2 |
| SPEC-015 | Arena 3D — footprint × chassi STL | 🔲 pendente | P2 |
| SPEC-016 | Workspace com abas (sem pop-out) | 🔲 pendente | P1 |
| SPEC-017 | Pop-out em janela nativa | 🧊 backlog, não iniciar sem pedido |
| SPEC-018 | Digital Twin (hardware remoto) | 🧊 backlog |
| SPEC-019 | Comissionamento curl\|bash | 🧊 backlog |
| SPEC-020 | Catálogo nichado | 🧊 backlog |

## Ordem de execução recomendada

```
1. SPEC-013 + SPEC-016 juntas   — mesmo arquivo (App.jsx), fazer numa tacada
2. SPEC-002                      — corrige dívida (project_id hardcoded) + sensores
3. SPEC-003                      — Folha de Eventos completa
4. SPEC-012                      — Pyodide (ADR obrigatório antes de começar)
5. SPEC-008                      — Supabase, pode intercalar a qualquer momento
6. SPEC-015                      — Arena 3D, depende das abas da SPEC-016
```

## Arquivos deste pacote

- `README.md` — este arquivo
- `AGENTS.md` — system prompt para agentes Gemini Antigravity
- `constitution.md` — os 8 princípios + decisões arquiteturais (D-001 a D-012)
- `BACKLOG.md` — itens registrados, não iniciar sem pedido explícito
- `SPEC-002-paineis-sensores.md`
- `SPEC-003-folha-eventos-completa.md`
- `SPEC-008-supabase.md`
- `SPEC-012-pyodide.md`
- `SPEC-013-decomposicao-app.md`
- `SPEC-015-ponte-3d.md`
- `SPEC-016-workspace-abas.md`

## Como usar com os agentes

1. Cole `AGENTS.md` como system prompt.
2. Aponte para a SPEC do momento (ordem sugerida acima).
3. Agente cria branch, commita por task, roda validação, abre PR.
4. PR só fecha com a Definição de Pronto inteira marcada — inclui P-5
   (testes) e P-8 (não-regressão) em toda SPEC.

## O que mudou desde o pacote anterior

- Produto deixou de ser SaaS comercial → é ferramenta pessoal. SPEC-006
  (auth multi-tenant robusta) e SPEC-009/010/011 (deploy público, Digital
  Twin, comissionamento) saíram do caminho crítico — foram para backlog
  ou reduzidas de escopo.
- Banco: Postgres via Docker próprio → **Supabase free tier** (SPEC-008
  reescrita, menor).
- Sandbox: mantém rota de migração para **Pyodide** — agora ainda mais
  justificada, porque uso pessoal não deveria pagar VPS 24/7 (D-012:
  custo operacional zero é requisito).
- Nova frente: **Arena 3D** (SPEC-015) — validação de footprint de
  componentes contra chassi STL importado, para o uso real com a Bambu A1.
  Decisão explícita (D-010): o Artifex **não modela** geometria, só
  **valida**. Motor de CAD próprio foi avaliado e descartado por P-6.
- Nova frente: **Workspace com abas** (SPEC-016), estilo Construct 3 —
  Bancada, Arena 2D, Arena 3D, Folha de Eventos e Editor cada um em aba,
  ocupando o painel inteiro. Pop-out em janela nativa foi conscientemente
  cortado do escopo desta rodada (SPEC-017, backlog).
- Todas as SPECs de código foram revisadas para citar explicitamente qual
  dos 8 princípios cada decisão técnica atende.

---

**Nota de nome:** o projeto passou a se chamar **Artifex**. Os documentos `SPEC-*` e os registros em `docs/adr/` preservam o nome da época (Maker Lab / CreareLabs) de propósito, como registro histórico.
