# Backlog — não iniciar sem pedido explícito do Rodrigo

Itens registrados para não se perderem, mas que não entram na fila de
execução atual. P-6 se aplica: cada um precisa de justificativa nova no
momento em que for ativado.

---

## SPEC-017 — Pop-out de abas em janela nativa

**Motivo do adiamento**: Rodrigo pediu explicitamente para tirar do escopo
imediato da SPEC-016 e focar só em abas por enquanto (decisão registrada
em D-009 da constituição v3).

**Esboço para quando for retomada**:

- `window.open()` cria janela filha; `ReactDOM.createPortal` renderiza o
  conteúdo da aba nela.
- Precisa clonar as tags `<style>` do Tailwind (injetadas pelo Vite) para
  o `document.head` da janela filha — sem isso, renderiza sem estilo.
- Zustand funciona naturalmente entre janelas (é estado externo ao React,
  vive no módulo JS compartilhado) **desde que seja o mesmo bundle/contexto
  de execução** — só funciona se a janela filha for da mesma origem e
  carregar o mesmo script, não um `iframe` cross-origin.
- React Flow e three.js (Arena 3D) precisam de atenção extra: canvas e
  WebGL context não sobrevivem a `postMessage` — o componente precisa
  remontar do zero na janela nova, não ser "movido".
- Fechar a janela pop-out precisa notificar a janela principal para a aba
  voltar ao estado "fechada" (ou reabrir docked).

**Estimativa quando ativada**: 10–16 horas, por cima do que a SPEC-016
já entrega.

---

## SPEC-018 — Digital Twin via WebSocket bidirecional (hardware real)

Retomar quando houver um caso de uso concreto de controlar hardware físico
remotamente através do Estúdio (hoje o comissionamento cobre "rodar uma vez
e pronto"; Digital Twin é para controle contínuo com feedback). Esboço
técnico já existia em versão anterior deste pacote — recuperar do
histórico se/quando for priorizado.

---

## SPEC-019 — Comissionamento físico (curl \| bash) usando Docker preservado

O `Dockerfile.sandbox` e `ast_guard.py` foram preservados (não deletados)
na SPEC-012 justamente para isso: gerar e servir um script de instalação
com SHA-256 que roda o código real num Raspberry Pi via `RPi.GPIO`. Ativar
quando o pipeline sim-to-real for a prioridade do momento.

---

## SPEC-020 — Catálogo nichado (Mechs, Automação Residencial, Scrapbots)

Fazia mais sentido no contexto comercial anterior (atrair públicos
diferentes). Em contexto de uso pessoal, só ativar se o Rodrigo sentir
falta de componentes específicos que o catálogo atual não cobre — nesse
caso, adicionar direto ao catálogo geral é mais simples (P-1) do que
criar sistema de nichos.

---

## Ideia não especificada — export STEP/OBJ na Arena 3D

Mencionado como não-objetivo explícito da SPEC-015 (só STL por enquanto).
Se o fluxo real de trabalho do Rodrigo usar STEP nativamente (comum em
Fusion 360), vale reavaliar — STL perde informação de precisão para
peças com curvas.

---

## Ideia não especificada — biblioteca de footprints da comunidade

Hoje o campo `footprint` é preenchido manualmente por componente no seed.
Se o catálogo crescer muito, vale avaliar importar de uma fonte existente
(ex: footprints do KiCad, que já tem milhares catalogados) em vez de
digitar cada um. Só ativar se o cadastro manual virar gargalo real —
por ora, P-1/P-6 dizem que preencher à mão os ~5 componentes que o
Rodrigo realmente usa é mais simples que construir um importador.
