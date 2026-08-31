import os
import csv
import tempfile
from pathlib import Path
from commissioning.state_classifier import classify_state, StateClassifier

def test_classify_state_recent_command():
    """Teste 1 — Classificação correta com comando recente (<= threshold) -> moving"""
    assert classify_state(last_actuator_command_ts=1000, now_ts=1200, threshold_ms=500) == "moving"
    assert classify_state(last_actuator_command_ts=1000, now_ts=1500, threshold_ms=500) == "moving"

def test_classify_state_no_recent_command():
    """Teste 2 — Classificação correta sem comando recente (> threshold) -> idle"""
    assert classify_state(last_actuator_command_ts=1000, now_ts=1501, threshold_ms=500) == "idle"
    assert classify_state(last_actuator_command_ts=1000, now_ts=2000, threshold_ms=500) == "idle"

def test_classify_state_initial_no_command():
    """Teste 3 — Sem nenhum comando ainda (last_ts=None) -> idle"""
    assert classify_state(last_actuator_command_ts=None, now_ts=1000, threshold_ms=500) == "idle"

def test_state_classifier_csv_and_transitions(tmp_path):
    """Teste 6 — Sequência de transições grava CSV corretamente com timestamps crescentes"""
    csv_file = tmp_path / "test-transitions.csv"
    classifier = StateClassifier(threshold_ms=500, csv_path=csv_file)

    # 1. Estado inicial é idle, nenhum evento gerado
    assert classifier.current_state == "idle"

    # 2. Comando de atuador recebido em t=1000 -> transição idle -> moving
    ev1 = classifier.on_actuator_command(ts_ms=1000)
    assert ev1 is not None
    assert ev1["type"] == "twin:physical_state"
    assert ev1["state"] == "moving"
    assert ev1["previous_state"] == "idle"
    assert ev1["timestamp"] == 1000

    # 3. Novo comando em t=1200 -> continua moving, sem novo evento
    ev2 = classifier.on_actuator_command(ts_ms=1200)
    assert ev2 is None
    assert classifier.current_state == "moving"

    # 4. Update em t=1400 (elapsed=200ms <= 500ms) -> continua moving, sem evento
    ev3 = classifier.update(now_ts_ms=1400)
    assert ev3 is None

    # 5. Update em t=1800 (elapsed=600ms > 500ms) -> transição moving -> idle
    ev4 = classifier.update(now_ts_ms=1800)
    assert ev4 is not None
    assert ev4["type"] == "twin:physical_state"
    assert ev4["state"] == "idle"
    assert ev4["previous_state"] == "moving"
    assert ev4["timestamp"] == 1800

    # 6. Desconexão em t=2500 -> transição idle -> unknown
    ev5 = classifier.on_disconnect(now_ts_ms=2500)
    assert ev5 is not None
    assert ev5["state"] == "unknown"
    assert ev5["previous_state"] == "idle"
    assert ev5["timestamp"] == 2500

    # 7. Reconexão em t=3000 -> transição unknown -> idle (já que last command foi em 1200)
    ev6 = classifier.on_connect(now_ts_ms=3000)
    assert ev6 is not None
    assert ev6["state"] == "idle"
    assert ev6["previous_state"] == "unknown"
    assert ev6["timestamp"] == 3000

    # 8. Validação do arquivo CSV
    assert csv_file.exists()
    with open(csv_file, "r", encoding="utf-8") as f:
        reader = csv.reader(f)
        rows = list(reader)

    # Header
    assert rows[0] == ["timestamp_ms", "previous_state", "new_state"]
    # Linhas de dados
    data_rows = rows[1:]
    assert len(data_rows) == 4

    assert data_rows[0] == ["1000", "idle", "moving"]
    assert data_rows[1] == ["1800", "moving", "idle"]
    assert data_rows[2] == ["2500", "idle", "unknown"]
    assert data_rows[3] == ["3000", "unknown", "idle"]

    # Timestamps estritamente crescentes
    timestamps = [int(r[0]) for r in data_rows]
    assert timestamps == sorted(timestamps)
