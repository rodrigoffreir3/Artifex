# AGENTS.md — Manual operacional (v3)

Cole este arquivo como system prompt antes de qualquer sessão de trabalho
com agentes Gemini Antigravity neste repositório.

## Contexto do projeto (mudou em v3)

**Maker Lab** é ferramenta **pessoal** do Rodrigo — não SaaS comercial.
Uso real: projetar peças de robótica para impressão 3D (Bambu Lab A1),
programar a eletrônica, validar em simulação (2D e 3D), comissionar no
hardware quando fizer sentido. Comercialização só se alguém pedir depois.

Isso muda prioridade (auth simples > multi-tenant robusto, custo zero >
infra sofisticada), **não muda o padrão de qualidade**. Os 8 princípios
abaixo são vinculantes independente de ser produto pessoal ou comercial.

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

## Estado do repositório (referência: commit `cc51ea4`)

```
maker-lab/
├── .github/workflows/ci.yml
├── maker-orchestrator/        # Go — WebSocket hub, Docker sandbox (alvo: reduzir após SPEC-012)
│   └── hub/client.go          # 511 linhas — protocolo, ast_guard call, docker spawn
├── brain/
│   ├── simulation_gateway.py  # Flask — API, catálogo, projetos, auth
│   ├── auth.py                # JWT + bcrypt, sem fallback de secret (D-006)
│   ├── ast_guard.py           # AST visitor real — alvo de reaproveito no Pyodide (SPEC-012)
│   └── seed_lab.py            # catálogo: Arduino, Pi, LED, HC-SR04, Servo, Motor, Protoboard
├── models.py                  # User, Project, Component
├── frontend/src/
│   ├── App.jsx                # 1536 linhas — MONOLÍTICO, alvo de SPEC-013
│   ├── components/
│   │   ├── AuthModal.jsx
│   │   └── PhysicsArena.jsx   # Arena 2D matter.js, raycast HC-SR04 funcional
│   ├── config/pinDefaults.js
│   ├── hooks/useWebSocket.js  # reconnect exponencial
│   ├── store/useMakerStore.js # tem dívida: project_id || 1 (corrigir em SPEC-002)
│   └── utils/validation.js, physicsUtils.js
```

## O que já está implementado (não reimplementar)

- Docker sandbox com limites de recurso + timeout 30s (`context.WithTimeout`)
- `ast_guard.py` — AST visitor real, não regex
- JWT sem fallback de secret (`os.environ["JWT_SECRET"]`)
- WebSocket reconnect exponencial, `CheckOrigin` respeitando `CORS_ORIGINS`
- CI no GitHub Actions
- Snap-to-grid 15px, handles invisíveis com hover
- Arena 2D com raycast analítico, detecta HC-SR04 via `nodes` prop
- Folha de Eventos com `print`, `sleep`, PIR — vocabulário parcial

## O que está pendente, por SPEC deste pacote

| SPEC | O que resolve |
|---|---|
| SPEC-002 | LDR/DHT11/PIR completos + remove `project_id \|\| 1` |
| SPEC-003 | Folha de Eventos — vocabulário completo, pinos configuráveis |
| SPEC-008 | Banco Supabase (Postgres free tier) |
| SPEC-012 | Sandbox → Pyodide (Python no browser, custo zero) |
| SPEC-013 | Decompõe App.jsx monolítico |
| SPEC-015 | Arena 3D — footprint de componentes × STL de chassi |
| SPEC-016 | Workspace com abas (Construct 3 style) |
| SPEC-017 | (backlog, não iniciar sem pedido explícito) Pop-out em janela nativa |

## Ordem de execução recomendada

```
1. SPEC-013 + SPEC-016 juntas   (mesmo arquivo — App.jsx — fazer numa tacada)
2. SPEC-002                      (painéis de sensores, corrige dívida)
3. SPEC-003                      (Folha de Eventos completa)
4. SPEC-012                      (Pyodide — muda arquitetura, exige ADR antes)
5. SPEC-008                      (Supabase — independente, pode intercalar)
6. SPEC-015                      (Arena 3D — depende de SPEC-016 já ter as abas)
```

## Protocolo de trabalho obrigatório

1. Ler `constitution.md` (8 princípios + decisões arquiteturais) antes de
   qualquer decisão.
2. Branch `spec/<NNN>-<slug>` antes de tocar qualquer arquivo.
3. Um commit por task da SPEC — nunca um commit gigante.
4. **P-5 não é opcional**: toda task de bug fix inclui o teste que prova
   o bug antes do fix. Toda task de feature inclui teste do caminho feliz
   e de pelo menos um caso de borda/erro.
5. Rodar a seção "Validação" da SPEC após cada commit.
6. PR só fecha com toda a "Definição de Pronto" marcada.
7. Decisão não coberta pela SPEC ou constituição: **parar, abrir issue**,
   não decidir sozinho e seguir.
8. Mudança de stack ou contrato entre camadas: ADR primeiro, aprovado em
   PR separado, **antes** da SPEC que depende dele.

## Regras de não tocar sem motivo explícito na SPEC (P-8)

- `forbiddenPatterns` / `FORBIDDEN_BUILTINS` do ast_guard — crescer é
  seguro, encolher exige justificativa de segurança por escrito.
- Contrato do mock GPIO (`digitalRead`, `analogRead`, `digitalWrite`,
  `pwmWrite`, `GPIO.*`) — adicionar é compatível, mudar assinatura é
  breaking change.
- Payload do protocolo `PIN_<n>_<tipo>_<valor>` — fonte da verdade é
  `useMakerStore.js`.
- Schema do banco em `models.py` — mudança de campo existente exige
  migração documentada.

## Health checks

```bash
python3 brain/simulation_gateway.py   # porta 5000
go run ./maker-orchestrator           # porta 8080 (até SPEC-012 reduzir)
cd frontend && npm run dev             # porta 5173

curl -s http://localhost:5000/components | python3 -m json.tool | head -20
curl -s http://localhost:8080/status

cd maker-orchestrator && go test ./...
python3 -m unittest discover -s . -p "test_*.py"
cd frontend && npm test && npm run build
```

## Estilo (aplicação prática de P-1 e P-2)

- **Go**: `gofmt`, erros sempre tratados (nunca `_` sem comentário
  explicando por quê), goroutines com cleanup claro.
- **Python**: `black` + `ruff`, type hints em funções públicas, sem
  `import *`, sem `except: pass`.
- **React**: functional components + hooks, Tailwind primeiro, sem `any`
  se algum dia migrar para TS.
- **Commits**: imperativo, português, escopo prefixado — ex:
  `feat(frontend): adiciona LDRPanel com validação de range`.
