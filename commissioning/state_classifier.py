"""
Maker Lab / CreareLabs — Consciência de Estado Físico (State Classifier - SPEC-022)
Classifica o estado físico do robô ('idle', 'moving', 'unknown') e registra transições em CSV estruturado.
"""

import os
import time
from pathlib import Path
from typing import Optional, Dict, Any

# Limiar padrão de inatividade (ms) para classificar o robô como "idle".
# 500ms cobre o intervalo típico entre comandos sucessivos de um loop de controle simples
# sem gerar oscilação rápida entre estados a cada comando isolado (P-1, legibilidade).
DEFAULT_IDLE_THRESHOLD_MS = 500

def get_idle_threshold_ms() -> int:
    env_val = os.environ.get("IMUNNO_STATE_IDLE_THRESHOLD_MS")
    if env_val:
        try:
            return int(env_val)
        except ValueError:
            pass
    return DEFAULT_IDLE_THRESHOLD_MS

def classify_state(last_actuator_command_ts: Optional[int], now_ts: int, threshold_ms: Optional[int] = None) -> str:
    """
    Regra de classificação pura e determinística (RF-1):
    - Se nunca recebeu comando: 'idle'
    - Se tempo decorrido <= threshold: 'moving'
    - Se tempo decorrido > threshold: 'idle'
    """
    if last_actuator_command_ts is None:
        return "idle"
    
    threshold = threshold_ms if threshold_ms is not None else get_idle_threshold_ms()
    elapsed = now_ts - last_actuator_command_ts
    if elapsed <= threshold:
        return "moving"
    return "idle"

class StateClassifier:
    """
    Gerenciador de ciclo de vida e histórico de transições de estado físico (RF-1 a RF-4).
    Registra transições atômicas no arquivo CSV especificado.
    """
    def __init__(self, threshold_ms: Optional[int] = None, csv_path: Optional[Path] = None):
        self.threshold_ms = threshold_ms if threshold_ms is not None else get_idle_threshold_ms()
        self.csv_path = csv_path or (Path(__file__).resolve().parent.parent / "runtime" / "state-transitions.csv")
        self.current_state = "idle"
        self.previous_state: Optional[str] = None
        self.last_actuator_command_ts: Optional[int] = None
        self.is_connected = True
        self._init_csv()

    def _init_csv(self):
        """Garante a existência do diretório e escreve cabeçalho CSV caso necessário (RF-4)."""
        try:
            self.csv_path.parent.mkdir(parents=True, exist_ok=True)
            if not self.csv_path.exists() or self.csv_path.stat().st_size == 0:
                with open(self.csv_path, "w", encoding="utf-8") as f:
                    f.write("timestamp_ms,previous_state,new_state\n")
        except Exception as e:
            print(f"⚠️ [STATE-CLASSIFIER]: Erro ao inicializar CSV ({self.csv_path}): {e}")

    def record_transition(self, prev_state: str, new_state: str, ts_ms: int):
        """Grava uma linha de transição no CSV (RF-4)."""
        try:
            self._init_csv()
            with open(self.csv_path, "a", encoding="utf-8") as f:
                f.write(f"{ts_ms},{prev_state},{new_state}\n")
        except Exception as e:
            print(f"⚠️ [STATE-CLASSIFIER]: Erro ao gravar transição no CSV: {e}")

    def on_actuator_command(self, ts_ms: Optional[int] = None) -> Optional[Dict[str, Any]]:
        """
        Chamado quando um comando válido de atuador é processado pelo bridge (RF-1).
        Retorna dicionário de evento caso ocorra mudança de estado.
        """
        now = ts_ms if ts_ms is not None else int(time.time() * 1000)
        self.last_actuator_command_ts = now
        self.is_connected = True
        return self._transition_to("moving", now)

    def update(self, now_ts_ms: Optional[int] = None) -> Optional[Dict[str, Any]]:
        """
        Avalia o estado atual com base no tempo decorrido.
        Chamado periodicamente pelo bridge.
        """
        now = now_ts_ms if now_ts_ms is not None else int(time.time() * 1000)
        if not self.is_connected:
            return self._transition_to("unknown", now)

        new_state = classify_state(self.last_actuator_command_ts, now, self.threshold_ms)
        return self._transition_to(new_state, now)

    def on_disconnect(self, now_ts_ms: Optional[int] = None) -> Optional[Dict[str, Any]]:
        """
        Chamado quando a conexão com o hardware é perdida (RF-3 - P-7).
        Transiciona para 'unknown'.
        """
        now = now_ts_ms if now_ts_ms is not None else int(time.time() * 1000)
        self.is_connected = False
        return self._transition_to("unknown", now)

    def on_connect(self, now_ts_ms: Optional[int] = None) -> Optional[Dict[str, Any]]:
        """
        Chamado quando a conexão com o hardware é restabelecida.
        """
        now = now_ts_ms if now_ts_ms is not None else int(time.time() * 1000)
        self.is_connected = True
        new_state = classify_state(self.last_actuator_command_ts, now, self.threshold_ms)
        return self._transition_to(new_state, now)

    def _transition_to(self, new_state: str, ts_ms: int) -> Optional[Dict[str, Any]]:
        if new_state == self.current_state:
            return None

        prev = self.current_state
        self.previous_state = prev
        self.current_state = new_state
        self.record_transition(prev, new_state, ts_ms)

        return {
            "type": "twin:physical_state",
            "state": new_state,
            "previous_state": prev,
            "timestamp": ts_ms
        }
