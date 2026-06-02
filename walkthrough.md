# Walkthrough: Hardening Completo do Sandbox, JWT Auth e Qualidade de Produção

Este documento apresenta a consolidação de engenharia realizada para a blindagem de segurança, autenticação e estabilidade do **Maker Labs PaaS**, cumprindo integralmente as especificações **SPEC-005-A**, **SPEC-006** e **SPEC-007**.

---

## 🔒 1. Isolamento Real do Sandbox (SPEC-005-A)

Migramos da varredura simples baseada em strings no host para a **execução de código CPython em containers Docker descartáveis e blindados** (`maker-sandbox`):
* **Comando Seguro do Orquestrador Go**:
  `docker run --rm --network=none --memory=64m --cpus=0.5 --pids-limit=32 --read-only --tmpfs=/tmp:size=10m --user=65534:65534 -v <temp_file>:/app/code.py:ro maker-sandbox python3 -u /app/code.py`
* **Limitação Total de Recursos**: Bloqueio de rede completo, 64MB de RAM, 0.5 CPU, limite de 32 PIDs (antifork bomb), filesystem root montado como somente-leitura.
* **Validação**: A suite de testes automatizados `test_sandbox.py` contendo **20 casos de testes** (com bypasses avançados via `importlib`, builtins e escape de subclasses) foi executada e **aprovada em 100% dos cenários**.

---

## 🔑 2. Autenticação JWT e Multi-Tenant (SPEC-006)

Substituímos o ID do projeto estático por isolamento completo por usuário logado:
* **Backend Flask**:
  * Utilização de `bcrypt` (work factor 12) para hash seguro de senhas.
  * Criação do decorator `@require_auth` e tokens baseados em `PyJWT` com 24 horas de validade.
  * Proteção e escopo multi-tenant em todos os endpoints (`/save`, `/project/<id>`, `/simulate`).
  * Criação automática de projeto default ao realizar registro.
* **Frontend React**:
  * Implementação de uma tela/modal moderna e minimalista de **Login / Registro** (`AuthModal.jsx`).
  * Criação de um interceptor global no Axios que injeta automaticamente o cabeçalho `Authorization: Bearer <token>`.
  * Adição de um dropdown seletor de projetos ativo do usuário logado e botão de **Sair/Logout** estilizado no header.

---

## 🧪 3. Qualidade Estrutural e Conexão Robusta (SPEC-007)

* **Testes em Go**: Criado `maker-orchestrator/hub/client_test.go` para testes de lógica pura do orquestrador (como parser de sinais e busca de palavras reservadas).
* **WebSocket com Backoff Exponencial**: Nova implementação baseada no hook customizado `useWebSocket.js` com reconexão automática e recuo exponencial (1s, 2s, 4s, 8s... até 30s) para manter a UI reativa mesmo se o orquestrador reiniciar.
* **Lockdown CORS**: CORS configurado na API Gateway a partir de domínios explícitos na env `CORS_ORIGINS`.
* **Mapeamento de Pinos**: Centralizado em `frontend/src/config/pinDefaults.js`.

---

## 🧪 Resultados dos Testes Gerais

* **Go Unit Tests**:
  ```bash
  === RUN   TestParseSignalProtocol
  --- PASS: TestParseSignalProtocol (0.00s)
  === RUN   TestScanForbiddenImports
  --- PASS: TestScanForbiddenImports (0.00s)
  PASS
  ok      maker-orchestrator/hub  0.008s
  ```
* **Suite de Testes do Sandbox**:
  `RESULTADO FINAL: 20 passou | 0 falhou | 0 timeout. 🎉 Sandbox aprovado em todos os casos!`
