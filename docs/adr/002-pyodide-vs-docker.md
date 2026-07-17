# ADR 002 — Pyodide (WASM) vs Server-Side Docker Sandbox

## Contexto

Até o commit `cc51ea4`, a simulação do código Python do usuário era enviada ao servidor, onde o `maker-orchestrator` criava um container Docker temporário. Embora seguro e robusto, esse modelo exige um servidor de compute rodando 24/7.
Como o Maker Lab v3 tornou-se uma ferramenta de **uso pessoal** do Rodrigo, o requisito **D-012 (custo operacional zero)** passou a ser prioritário. Pagar por VPS de execução contínua vai contra esse princípio.

## Decisão

Migrar a execução da simulação do Docker no servidor para o **Pyodide** (CPython compilado em WebAssembly) rodando diretamente no navegador do usuário via **Web Worker**.

1. **AST Guard**: Mantido na primeira camada de segurança (D-003, fail closed). Ele rodará via Pyodide para analisar a AST do código antes da execução principal.
2. **Workers**: O Pyodide rodará em uma thread separada (`Web Worker`) para não bloquear a interface.
3. **GPIO Mock**: Será injetado como um script Python prévio para manter o protocolo universal de sinais.

## Consequências

- **Positivas**:
  - Custo operacional de servidor reduzido a zero (D-012).
  - Execução offline nativa.
  - Menor latência de rede na simulação.
- **Negativas**:
  - O navegador precisa baixar ~10MB do Pyodide no primeiro carregamento (mitigado por cache HTTP).
  - Execução no worker requer tratamento assíncrono para interrupções (`time.sleep` em passos curtos).
- **Status**: Aprovado.
