# Artifex — Spec Pack v4

Contexto de produto (v4, alinhado a `constitution.md`): **plataforma de referência (physical AI / robótica educacional)**.
Uso real: projetar peças de robótica para impressão 3D (Bambu Lab A1), programar a eletrônica (visual e textual), validar em simulação física e gráfica (2D/3D) e comissionar diretamente em hardware físico (ESP32, Arduino Uno e Raspberry Pi). Habilita demonstrações comerciais e licenciamento para cursos e escolas.
Multi-tenant permanece **fora de escopo** até decisão futura explícita (ver `constitution.md` v4).

Repositório: https://github.com/rodrigoffreir3/Artifex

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

| SPEC | Título | Status | Observação |
|---|---|---|---|
| SPEC-002 | Painéis de sensores (LDR/DHT11/PIR) | ✅ implementada | Painéis interativos e validação na borda |
| SPEC-003 | Folha de Eventos completa | ✅ implementada | Transpila reativamente para Python no Monaco |
| SPEC-008 | Banco Supabase (Postgres free tier) | ✅ implementada | `DATABASE_URL` com `NullPool` (porta 6543) + fallback SQLite |
| SPEC-012 | Sandbox → Pyodide (custo zero) | ✅ implementada | Pyodide WASM no browser + `ast_guard.py` fail-closed |
| SPEC-013 | Decomposição do App.jsx | ✅ implementada | Componentes separados (`MakerStudio`, `Toolbar`, `Sidebar`, etc.) |
| SPEC-015 | Arena 3D — footprint × chassi STL | ✅ implementada | Importação STL, AABB e exportação de gabarito `.svg` |
| SPEC-016 | Workspace com abas (sem pop-out) | ✅ implementada | 5 abas estilo Construct 3 + terminal inferior fixo |
| SPEC-017 | Pop-out em janela nativa | 🧊 backlog | Não iniciar sem pedido explícito |
| SPEC-018 / FIX | Digital Twin bidirecional (20Hz) | 🟡 código pronto | Coberto por testes; pendente validação em ESP32 físico |
| SPEC-019 | Comissionamento cross-platform | 🟡 código pronto | ESP32, Arduino Uno (`.ino`) e RPi; pendente validação em placa física |
| SPEC-020 | Catálogo nichado | 🧊 backlog | 54 componentes curados sincronizáveis via `brain/seed_fritzing.py` |
| SPEC-021 | Fix de auditoria | ✅ implementada | Hardening e limpeza de auditoria |
| SPEC-022 | Consciência de estado físico | ✅ implementada | Classificador `IDLE`/`MOVING`/`unknown` + CSV |

## Arquivos principais deste pacote

- `README.md` — este arquivo (alinhado à v4)
- `AGENTS.md` — manual operacional para agentes (v4)
- `constitution.md` — os 8 princípios + decisões arquiteturais (D-001 a D-012)
- `BACKLOG.md` — itens registrados, não iniciar sem pedido explícito
- `SPEC-*.md` — especificações individuais

## Como usar com os agentes

1. Leia `constitution.md` e `AGENTS.md`.
2. Aponte para a SPEC ou frente do momento.
3. Aplique P-5 (testes reais) e P-8 (não-regressão) antes de concluir.
4. Valide `pytest`, `vitest`, build do frontend e `go test` no CI.

---

**Nota de nome:** o projeto passou a se chamar **Artifex**. Os documentos `SPEC-*` e os registros em `docs/adr/` preservam o nome da época (Maker Lab / CreareLabs) de propósito, como registro histórico (P-8).
