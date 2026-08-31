# SPEC-022 — Consciência de Estado Físico (State Classifier)

> **Status:** ✅ CONCLUÍDA
> **Evidência:** Implementado em `commissioning/state_classifier.py`, `scripts/bridge_esp32.py`, `frontend/src/hooks/useDigitalTwin.js`, `tests/test_state_classifier.py`, `tests/test_e2e_digital_twin.py` e `frontend/src/tests/digitalTwin.test.js`.
> **Prioridade:** P1 — Base para telemetria de estado e pesquisa
> **Princípios em foco:** P-1, P-4, P-5, P-6, P-7

**Vinculação:** subordinada à `constitution.md`. Depende da SPEC-018-FIX
já estar aplicada (o stream `twin:actuator_command`/`twin:sensor_report`
precisa estar funcionando de ponta a ponta antes deste módulo ter o que
ler).

**Contexto:** este módulo nasce do plano de doutorado direto do Rodrigo
(fusão de detecção host + energia, condicionada ao estado físico do
robô), mas é **contribuição real ao produto CreareLabs por si só**,
independente do rumo acadêmico. Ele não implementa a fusão nem a
detecção — só produz e expõe o sinal de estado, que qualquer sistema
externo (incluindo a pesquisa) pode consumir depois.

---

## 1. Escopo

**Dentro do escopo:** classificar o robô simulado/físico em um de dois
estados discretos (`idle`, `moving`), emitir esse estado em tempo real
via WebSocket, e registrar histórico de transição de estado de forma
estruturada e exportável.

**Fora do escopo, deliberadamente:**
- Qualquer lógica de detecção de intrusão, fusão de sinal, ou modelo
  estatístico/ML. Isso é ferramenta de pesquisa separada, roda fora do
  CreareLabs, só consumindo o que este módulo expõe.
- Estados adicionais (girando, evitando obstáculo, colidindo). Fica
  registrado como extensão futura natural, não implementar agora
  (P-6, complexidade sem consumidor real hoje).
- Qualquer integração direta com Imunno ou GreenToken. Este módulo não
  conhece a existência deles — ele só produz um sinal público, quem
  quiser cruzar com outro sinal faz isso por fora.

---

## 2. Requisitos

### RF-1 — Classificador de estado por janela de inatividade

Criar `commissioning/state_classifier.py` (roda junto com
`bridge_esp32.py`, no mesmo processo ou como módulo importado — decisão
de integração no item RF-2).

Regra de classificação, simples e determinística:

```python
STATE_IDLE_THRESHOLD_MS = 500  # configurável via env IMUNNO_STATE_IDLE_THRESHOLD_MS

def classify_state(last_actuator_command_ts, now_ts):
    if last_actuator_command_ts is None:
        return "idle"
    elapsed = now_ts - last_actuator_command_ts
    if elapsed <= STATE_IDLE_THRESHOLD_MS:
        return "moving"
    return "idle"
```

`last_actuator_command_ts` é atualizado toda vez que um
`twin:actuator_command` válido (já passou pela validação da
SPEC-018-FIX, item 3) é processado pelo bridge.

**Por que 500ms como default:** cobre o intervalo típico entre comandos
sucessivos de um loop de controle simples sem gerar oscilação rápida
entre estados a cada comando isolado. Documentar essa escolha no próprio
código como comentário, não deixar número mágico sem explicação (P-1,
legibilidade).

### RF-2 — Emissão do estado via WebSocket

No `bridge_esp32.py`, a cada mudança de estado (não a cada tick — só
quando o valor muda, para não inundar o canal), fazer broadcast:

```python
{
  "type": "twin:physical_state",
  "state": "moving",  # ou "idle" ou "unknown"
  "previous_state": "idle",
  "timestamp": <epoch_ms>
}
```

O frontend (`useDigitalTwin.js`) ganha um novo campo de retorno,
`physicalState`, atualizado ao receber essa mensagem, seguindo o mesmo
padrão já usado para `twinStatus`.

### RF-3 — Estado "unknown" em vez de reuso do último estado (P-7)

Se o bridge perder conexão com o hardware (o fail-safe de 3s da
SPEC-018-FIX já detecta isso), o estado físico passa a ser `"unknown"`
explicitamente, nunca continua reportando o último estado conhecido como
se ainda fosse válido. Isso é aplicação direta do princípio "nada fica
em silêncio": estado desconhecido tem que aparecer como desconhecido, não
como uma suposição otimista.

```python
if digital_twin_status == "disconnected":
    current_state = "unknown"
```

### RF-4 — Registro estruturado de transição de estado

Toda mudança de estado grava uma linha em
`runtime/state-transitions.csv` (caminho já separado de log de auditoria,
seguindo o padrão definido na SPEC-POLIMENTO-001 para `runtime/`):

```csv
timestamp_ms,previous_state,new_state
1735500000123,idle,moving
1735500003450,moving,idle
```

Esse arquivo é o que qualquer análise externa (incluindo a pesquisa de
doutorado) vai importar depois para cruzar com os logs do Imunno e do
GreenToken pelo timestamp. Formato CSV simples, sem dependência de
biblioteca nova (P-6).

### RF-5 — Configuração exposta, sem valor mágico escondido

Adicionar ao `.env.example` do CreareLabs:

```env
# Limiar de inatividade (ms) para classificar o robô como "idle".
# Ver commissioning/state_classifier.py para o raciocínio por trás do valor.
IMUNNO_STATE_IDLE_THRESHOLD_MS=500
```

---

## 3. Testes obrigatórios (P-5)

### Teste 1 — Classificação correta com comando recente
`classify_state(last_ts=1000, now_ts=1200)` com threshold 500ms retorna
`"moving"`.

### Teste 2 — Classificação correta sem comando recente
`classify_state(last_ts=1000, now_ts=2000)` com threshold 500ms retorna
`"idle"`.

### Teste 3 — Sem nenhum comando ainda
`classify_state(last_ts=None, now_ts=1000)` retorna `"idle"` (estado
inicial padrão, robô nunca recebeu comando).

### Teste 4 (E2E) — Transição vira evento de WebSocket
Simular dois `twin:actuator_command` seguidos (dentro da janela) e depois
silêncio por mais que o threshold. Confirmar que exatamente dois eventos
`twin:physical_state` são emitidos: um para `idle → moving`, outro para
`moving → idle` (não um evento por tick, só nas transições reais).

### Teste 5 — Desconexão gera "unknown", não reuso do último estado
Forçar o fail-safe de 3s da SPEC-018-FIX disparar e confirmar que o
próximo `twin:physical_state` emitido é `"unknown"`, não o último estado
válido antes da queda.

### Teste 6 — CSV é escrito corretamente
Rodar uma sequência de transições e confirmar que
`runtime/state-transitions.csv` contém exatamente as linhas esperadas, na
ordem certa, com timestamp monotonicamente crescente.

---

## 4. Critérios de Aceite

- **CA-1**: com o Digital Twin conectado e nenhum comando de atuador
  enviado por 2 segundos, o estado reportado é `idle`.
- **CA-2**: enviar um `digitalWrite` da Bancada faz o estado virar
  `moving` em até 100ms, e voltar a `idle` sozinho depois do threshold
  configurado, sem intervenção manual.
- **CA-3**: desconectar o ESP32 fisicamente faz o estado virar `unknown`
  dentro de 3 segundos (mesmo prazo do fail-safe já existente), nunca
  ficando preso no último estado válido.
- **CA-4**: `runtime/state-transitions.csv` existe e é legível por
  `pandas.read_csv()` sem erro, após uma sessão de uso qualquer.

---

## 5. Definição de Pronto

- [x] `state_classifier.py` implementado com a regra do RF-1
- [x] Broadcast `twin:physical_state` funcionando (RF-2)
- [x] Estado `unknown` em desconexão, não reuso de estado antigo (RF-3)
- [x] CSV de transição sendo gravado (RF-4)
- [x] Threshold configurável via `.env`, documentado (RF-5)
- [x] Testes 1 a 6 passando, cada um comprovadamente capaz de falhar
- [x] CA-1 a CA-4 confirmados manualmente com hardware físico

---

Não implementa a fusão de sinais, não conhece o Imunno nem o GreenToken,
não decide o que é "anômalo". Ela produz um CSV com estado e timestamp.
Qualquer coisa além disso é o trabalho de pesquisa em si, fora do
CreareLabs, e fica por conta do próprio experimento acadêmico.
