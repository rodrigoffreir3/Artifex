# AGENTS.md — Manual operacional (v4)

Leia este arquivo junto com `constitution.md` (v4) antes de qualquer sessão de trabalho neste repositório.

## Contexto do projeto (v4)

**Artifex** é uma **plataforma de referência (physical AI / robótica educacional)**.
Uso real: projetar peças de robótica para impressão 3D (Bambu Lab A1), programar a eletrônica (Folha de Eventos + Python no Monaco), validar em simulação física 2D e dimensional 3D, e comissionar diretamente em hardware físico (**ESP32**, **Arduino Uno** e **Raspberry Pi**). Habilita demonstrações comerciais e licenciamento para cursos e escolas.

A mudança de contexto para v4 **não** implica migração para multi-tenant (continua fora de escopo até decisão futura explícita). Os 8 princípios e as 12 decisões arquiteturais (D-001 a D-012) permanecem vinculantes.

## Os 8 princípios — protocolo de decisão do agente

Antes de escrever qualquer código, o agente valida contra estes 8 pontos.
Em dúvida sobre qual princípio prevalece, para e pergunta — não assume.

1. **P-1 Simplicidade** — a solução mais simples que resolve, resolve.
2. **P-2 Legibilidade** — otimize para quem lê, não para quem escreve.
3. **P-3 Manutenibilidade** — mudar uma coisa não deve tocar sete arquivos.
4. **P-4 Zero trust** — toda entrada é hostil até validada. Fail closed.
5. **P-5 Testes sempre** — bug fix vem com teste que reproduz o bug antes
   do fix. Feature vem com teste de caminho feliz, borda e erro.
6. **P-6 Complexidade justificada** — biblioteca/abstração nova exige
   resposta escrita: o que o simples não resolve, custo de manutenção,
   o que acontece se não fizer.
7. **P-7 Bugs alertam, nunca silenciam** — `except: pass` e equivalentes
   são proibidos. Todo erro é corrigido, propagado ou logado+visível.
8. **P-8 Não quebrar o que existe** — refatoração exige motivo real (bug,
   gargalo medido, bloqueio de feature). Toda SPEC declara critério de
   não-regressão.

Texto completo com exemplos: `constitution.md`.

## Estado atual do repositório

```
Artifex/
├── .github/workflows/ci.yml       # Go + Pytest + Vitest + Vite build (fail-closed)
├── pytest.ini                     # Coleta isolada em tests/
├── brain/
│   ├── simulation_gateway.py      # Flask 3 — API, catálogo, projetos, auth, comissionamento
│   ├── auth.py                    # JWT + bcrypt
│   ├── seed_fritzing.py           # Sincronização incremental dos 54 componentes curados
│   └── seed_lab.py                # Seed destrutivo mínimo (apenas dev/testes isolados)
├── commissioning/
│   ├── ast_guard.py               # AST visitor fail-closed (reaproveitado no Pyodide)
│   ├── transpiler.py              # Roteamento de alvos: esp32, arduino_uno, raspberrypi
│   ├── state_classifier.py        # Classificador de estado físico (IDLE/MOVING/unknown)
│   └── targets/                   # esp32_shim.py, rpi_shim.py, arduino_uno_codegen.py, esp32_twin_firmware.py
├── scripts/
│   ├── flash_esp32.py             # Gravador USB ESP32 (SHA-256, ARTIFEX_API_URL / PORT)
│   ├── flash_arduino.py           # Gravador USB Arduino Uno via arduino-cli / .ino (SHA-256)
│   └── bridge_esp32.py            # Ponte Serial/WebSocket do Digital Twin (20Hz + --simulate)
├── models.py                      # User, Project, Component, CommissionedScript
├── maker-orchestrator/            # Go — legado fora do caminho crítico (mantido por P-8)
├── frontend/src/
│   ├── App.jsx                    # Orquestração enxuta de workspace e auth
│   ├── components/                # MakerStudio, Toolbar, Sidebar, PhysicsArena, Arena3D, EventSheet, CommissionModal
│   ├── config/pinDefaults.js      # Única fonte de verdade de pinos (D-007)
│   ├── hooks/                     # usePyodide.js, useDigitalTwin.js, useWebSocket.js
│   ├── store/useMakerStore.js     # Estado volátil Zustand (D-004)
│   ├── utils/                     # eventCodegen.js, electricalUtils.js, physicsUtils.js, footprintCollision.js, validation.js
│   └── workers/pyodide.worker.js  # Execução Python WASM cooperativa
└── tests/                         # Suíte Pytest com banco SQLite temporário isolado em conftest.py
```

## O que já está implementado (não reimplementar)

- Bancada React Flow em 5 abas (`Bancada`, `Folha de Eventos`, `Editor Monaco`, `Arena 2D`, `Arena 3D`) + terminal fixo
- Painéis interativos de sensores (`HC-SR04`, `LDR`, `DHT11`, `PIR`) e proteção elétrica em tempo real
- Folha de Eventos com codegen reativo para Python e sandbox Pyodide WASM + `ast_guard.py`
- Arena 2D (`Matter.js`) com raycasting analítico, inicialização via `motorsToForces` e botão **Reiniciar Robô**
- Arena 3D (`Three.js`) com importação STL, checagem AABB de footprints e exportação `.svg`
- Persistência Flask + SQLAlchemy (`DATABASE_URL` Supabase com `NullPool` ou SQLite local com criação automática de `instance/`)
- Comissionamento (`ESP32`, `Arduino Uno` `.ino` e `Raspberry Pi`) com AST Guard, SHA-256 e validade de 24h
- Digital Twin bidirecional (`bridge_esp32.py` + `useDigitalTwin.js` + `state_classifier.py`)
- Isolamento fail-closed do banco de testes em `tests/conftest.py` (nunca toca `instance/hardware.db`)

## Regras de não tocar sem motivo explícito (P-8)

- Identificadores internos legados preservados de propósito: `MakerStudio`, `MakerNode`, `useMakerStore`, chaves do navegador (`maker_token`, `maker_username`, `maker_auth_logout`), pasta `maker-orchestrator` e textos históricos em `spec-drivens/SPEC-*`.
- `forbiddenPatterns` / `FORBIDDEN_BUILTINS` do `ast_guard` — crescer é seguro, encolher exige justificativa de segurança por escrito.
- Contrato do mock GPIO (`digitalRead`, `analogRead`, `digitalWrite`, `analogWrite`, `pwmWrite`, `GPIO.*`) — adicionar é compatível, mudar assinatura é breaking change.
- Payload do protocolo `PIN_<n>_<tipo>_<valor>` — fonte da verdade é `useMakerStore.js`.
- Schema do banco em `models.py` — mudança de campo existente exige migração documentada.

## Health checks e testes

```bash
# Backend (use PORT alternativa se a porta 5000 estiver ocupada na máquina)
PORT=5001 python brain/simulation_gateway.py

# Frontend (acessar via http://localhost:5173, não 127.0.0.1, por conta do CORS)
cd frontend && VITE_API_URL=http://localhost:5001 npm run dev

# Restaurar/sincronizar catálogo de 54 componentes sem apagar usuários/projetos
python brain/seed_fritzing.py

# Suítes completas (sempre executadas no CI)
pytest -v
cd frontend && npm test && npm run build
cd maker-orchestrator && go test -v ./...
```

## Estilo (aplicação prática de P-1 e P-2)

- **Go**: `gofmt`, erros sempre tratados (nunca `_` sem comentário explicando por quê), goroutines com cleanup claro.
- **Python**: type hints em funções públicas, sem `import *`, sem `except: pass`.
- **React**: functional components + hooks, Tailwind primeiro, botões de ação primária com `shrink-0 whitespace-nowrap`.
- **Commits**: imperativo, português, escopo prefixado — ex: `feat(commissioning): adiciona transpilador para Arduino Uno (.ino)`. Somente commitar/enviar push quando solicitado explicitamente.
