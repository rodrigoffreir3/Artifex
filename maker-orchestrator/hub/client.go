package hub

import (
	"bufio"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"log"
	"net/http"
	"os"
	"os/exec"
	"strings"
	"sync"
	"time"

	"github.com/gorilla/websocket"
)

var upgrader = websocket.Upgrader{
	ReadBufferSize:  1024,
	WriteBufferSize: 1024,
	CheckOrigin: func(r *http.Request) bool {
		origin := r.Header.Get("Origin")
		allowed := os.Getenv("CORS_ORIGINS")
		if allowed == "" {
			return true // dev fallback
		}
		for _, o := range strings.Split(allowed, ",") {
			if strings.TrimSpace(o) == origin {
				return true
			}
		}
		return false
	},
}

// ============================================================
// FASE 3: SANDBOX ESTÁTICO
// Lista de padrões proibidos no código do usuário.
// A varredura ocorre ANTES de spawnar qualquer processo.
// Cobre tanto imports diretos quanto técnicas de bypass (eval, exec).
// ============================================================
var forbiddenPatterns = []string{
	"import os",
	"import subprocess",
	"import socket",
	"import sys",
	"import pty",
	"import shutil",
	"import ctypes",
	"import multiprocessing",
	"from os ",
	"from os.",
	"from subprocess",
	"from socket",
	"from sys",
	"__import__",
	"eval(",
	"exec(",
	"compile(",
	"open(",
}

// ============================================================
// TIPOS E STRUCTS
// ============================================================

type Client struct {
	Hub         *Hub
	Conn        *websocket.Conn
	Send        chan []byte
	ActiveCmd   *exec.Cmd
	ActiveStdin io.WriteCloser
}

type MessageData struct {
	ProjectID int    `json:"project_id"`
	Type      string `json:"type"`
	Payload   string `json:"payload"`
}

type HubResponse struct {
	Status  string `json:"status"`
	Message string `json:"message"`
}

// ============================================================
// FASE 3: PROTOCOLO DE SINAIS UNIVERSAL
//
// Formatos aceitos vindos do React:
//   PIN_14_D_1          → Digital:   pino 14, valor 1 (HIGH)
//   PIN_11_A_15.4       → Analógico: pino 11, valor 15.4 (float, ex: cm do HC-SR04)
//   PIN_9_PWM_128_50    → PWM:       pino 9, valor 128, duty cycle 50%
// ============================================================

// parseSignalProtocol valida o formato do sinal antes de injetá-lo no Python.
// Retorna o payload normalizado ou erro descritivo para o frontend.
// Função isolada para facilitar testes unitários sem depender do WebSocket.
func parseSignalProtocol(payload string) (string, error) {
	if !strings.HasPrefix(payload, "PIN_") {
		return "", fmt.Errorf("formato inválido: deve começar com PIN_")
	}

	parts := strings.Split(payload, "_")

	if len(parts) < 4 {
		return "", fmt.Errorf("formato inválido: partes insuficientes em '%s'", payload)
	}

	signalType := parts[2]

	switch signalType {

	case "D": // Digital: PIN_<pino>_D_<0|1>
		if len(parts) != 4 {
			return "", fmt.Errorf("digital deve ter formato PIN_<pino>_D_<0|1>")
		}
		val := parts[3]
		if val != "0" && val != "1" {
			return "", fmt.Errorf("valor digital inválido '%s': use 0 ou 1", val)
		}

	case "A": // Analógico: PIN_<pino>_A_<float>
		if len(parts) != 4 {
			return "", fmt.Errorf("analógico deve ter formato PIN_<pino>_A_<valor>")
		}

	case "PWM": // PWM: PIN_<pino>_PWM_<valor>_<duty_cycle>
		if len(parts) != 5 {
			return "", fmt.Errorf("PWM deve ter formato PIN_<pino>_PWM_<valor>_<duty_cycle>")
		}

	default:
		return "", fmt.Errorf("tipo de sinal desconhecido '%s': use D, A ou PWM", signalType)
	}

	return payload, nil
}

// scanForbiddenImports varre o código do usuário em busca de padrões perigosos.
// Retorna o primeiro padrão encontrado, ou string vazia se o código for seguro.
// Case-insensitive para evitar bypass por capitalização.
func scanForbiddenImports(code string) string {
	lowerCode := strings.ToLower(code)
	for _, pattern := range forbiddenPatterns {
		if strings.Contains(lowerCode, strings.ToLower(pattern)) {
			return pattern
		}
	}
	return ""
}

// ============================================================
// MOCK PYTHON — FASE 3
//
// Injetado antes do código do usuário. Responsabilidades:
//  1. Simular GPIO com suporte a Digital, Analógico (float) e PWM
//  2. Escutar stdin em background thread (Go → Python)
//  3. Emitir [GPIO_ACTION] e [PWM_ACTION] no stdout para o Go rotear
//
// Separação de eventos:
//
//	[GPIO_ACTION] → sinais digitais de saída
//	[PWM_ACTION]  → sinais PWM/analógicos contínuos (brilho, velocidade)
//
// flush=True em todos os prints garante entrega imediata pelo pipe,
// evitando travamento de buffer especialmente no Windows.
// ============================================================
const matrixMock = `
import sys
import threading

class GPIO:
    BCM, BOARD = 10, 11
    OUT, IN    = 1,  0
    HIGH, LOW  = 1,  0

    # Estado separado por tipo de sinal para evitar colisão de tipos int/float
    _digital = {}  # pino → int (0 ou 1)
    _analog  = {}  # pino → float (ex: 15.4 cm do HC-SR04)
    _pwm     = {}  # pino → {"value": int, "duty": int}

    @staticmethod
    def setmode(mode): pass

    @staticmethod
    def setup(pin, mode): pass

    @staticmethod
    def output(pin, state):
        GPIO._digital[pin] = int(state)
        print(f"[GPIO_ACTION]: PIN {pin}_D_{int(state)}", flush=True)

    @staticmethod
    def input(pin):
        return GPIO._digital.get(pin, GPIO.LOW)

    @staticmethod
    def analogRead(pin):
        return GPIO._analog.get(pin, 0.0)

    @staticmethod
    def analogWrite(pin, value):
        GPIO._pwm[pin] = value
        # PWM_ACTION: React usa para animar brilho de LED, velocidade de motor, etc.
        print(f"[PWM_ACTION]: PIN {pin} -> ANALOG {value}", flush=True)

    @staticmethod
    def pwmWrite(pin, value, duty_cycle=50):
        GPIO._pwm[pin] = {"value": value, "duty": duty_cycle}
        print(f"[PWM_ACTION]: PIN {pin}_PWM_{value}_{duty_cycle}", flush=True)


# ============================================================
# THREAD DE ESCUTA DO GO
# Roda em background e atualiza o estado dos pinos conforme
# o Go injeta sinais via stdin usando o Protocolo Universal.
#
# Formatos recebidos:
#   PIN_14_D_1        → digital HIGH no pino 14
#   PIN_11_A_15.4     → 15.4 cm lidos pelo HC-SR04 no pino 11
#   PIN_9_PWM_128_50  → PWM no pino 9, duty cycle 50%
# ============================================================
def _listen_to_go():
    while True:
        try:
            line = sys.stdin.readline()
            if not line:
                break

            line = line.strip()
            if not line.startswith("PIN_"):
                continue

            parts = line.split("_")
            if len(parts) < 4:
                continue

            pin      = int(parts[1])
            sig_type = parts[2]

            if sig_type == "D":
                GPIO._digital[pin] = int(parts[3])

            elif sig_type == "A":
                # Float preservado: distância do ultrassônico chega como 15.4, não 15
                GPIO._analog[pin] = float(parts[3])

            elif sig_type == "PWM" and len(parts) == 5:
                GPIO._pwm[pin] = {
                    "value": int(parts[3]),
                    "duty":  int(parts[4])
                }

        except Exception:
            break


_listener = threading.Thread(target=_listen_to_go, daemon=True)
_listener.start()


# ============================================================
# MÓDULO RPi FAKE
# Compatibilidade com código que usa "import RPi.GPIO as GPIO"
# ============================================================
from types import ModuleType

_rpi_module      = ModuleType("RPi")
_rpi_module.GPIO = GPIO
sys.modules["RPi"]      = _rpi_module
sys.modules["RPi.GPIO"] = GPIO


# Funções helper expostas ao código do usuário
# Estilo Arduino C para familiaridade com iniciantes
def digitalWrite(pin, state):            GPIO.output(pin, state)
def digitalRead(pin):                    return GPIO.input(pin)
def analogRead(pin):                     return GPIO.analogRead(pin)
def analogWrite(pin, value):             GPIO.analogWrite(pin, value)
def pwmWrite(pin, value, duty_cycle=50): GPIO.pwmWrite(pin, value, duty_cycle)
`

// ============================================================
// PUMP DE LEITURA — Loop principal do cliente WebSocket
// ============================================================

func (c *Client) readPump() {
	defer func() {
		c.Hub.Unregister <- c
		c.Conn.Close()
	}()

	for {
		_, message, err := c.Conn.ReadMessage()
		if err != nil {
			break
		}

		var msgData MessageData
		if err := json.Unmarshal(message, &msgData); err != nil {
			continue
		}

		sendMsg := func(status, msg string) {
			resp := HubResponse{Status: status, Message: msg}
			b, _ := json.Marshal(resp)
			c.Send <- b
		}

		switch msgData.Type {

		// ==========================================
		// EVENTO: INTERAÇÃO COM COMPONENTE (GPIO INPUT)
		// Valida o protocolo antes de injetar no processo Python.
		// ==========================================
		case "gpio_input":
			if c.ActiveStdin == nil {
				continue
			}

			signal, err := parseSignalProtocol(msgData.Payload)
			if err != nil {
				sendMsg("system", fmt.Sprintf("⚠️ Sinal inválido ignorado: %s", err.Error()))
				continue
			}

			c.ActiveStdin.Write([]byte(signal + "\n"))

		// ==========================================
		// EVENTO: PARAR SIMULAÇÃO
		// ==========================================
		case "simulation_stop":
			if c.ActiveCmd != nil && c.ActiveCmd.Process != nil {
				c.ActiveCmd.Process.Kill()
				fmt.Println("🛑 [SISTEMA]: Simulação abortada pelo usuário.")
				sendMsg("system", "⚠️ Simulação abortada pelo usuário.")
			}

		// ==========================================
		// EVENTO: INICIAR SIMULAÇÃO
		// ==========================================
		case "simulation_start":
			fmt.Println("\n🎯 [GO]: Simulação iniciada — Protocolo Universal de Sinais ativo.")

			// --- FASE 3: HARDENING ESTÁTICO ---
			// Varre o código ANTES de criar qualquer arquivo ou processo.
			// Bloqueia imports perigosos E técnicas de bypass (eval, exec).
			if forbidden := scanForbiddenImports(msgData.Payload); forbidden != "" {
				fmt.Printf("🚨 [SEGURANÇA]: Padrão proibido detectado: '%s'\n", forbidden)
				sendMsg("stderr", fmt.Sprintf(
					"🚫 Código bloqueado pelo sandbox: uso de '%s' não é permitido na plataforma.",
					forbidden,
				))
				sendMsg("finished", "BLOQUEADO_PELO_SANDBOX")
				continue
			}

			// --- FASE 3: AST-BASED SECURITY GUARD ---
			// Escreve o código cru do usuário em um arquivo temporário para validação de sintaxe e segurança AST
			astUserFile, err := os.CreateTemp("", "user_code_*.py")
			if err != nil {
				sendMsg("stderr", "Erro interno: falha ao preparar validação de segurança AST.")
				continue
			}
			if _, err := astUserFile.Write([]byte(msgData.Payload)); err != nil {
				sendMsg("stderr", "Erro interno: falha ao salvar validação de segurança AST.")
				os.Remove(astUserFile.Name())
				continue
			}
			astUserFile.Close()

			// Executa o ast_guard.py (carregando do ambiente para compatibilidade Docker)
			guardPath := os.Getenv("AST_GUARD_PATH")
			if guardPath == "" {
				fmt.Println("⚠️ [ORQUESTRADOR]: AST_GUARD_PATH não configurada. Simulação Docker indisponível.")
				sendMsg("stderr", "Erro: Simulação Docker não configurada no servidor.")
				sendMsg("finished", "ERRO")
				continue
			}
			astCmd := exec.Command("python3", guardPath, astUserFile.Name())

			astOutputBytes, astErr := astCmd.CombinedOutput()
			os.Remove(astUserFile.Name())

			if astErr != nil {
				astMsg := strings.TrimSpace(string(astOutputBytes))
				fmt.Printf("🚨 [SEGURANÇA - AST]: Código bloqueado: %s\n", astMsg)
				sendMsg("stderr", astMsg)
				sendMsg("finished", "BLOQUEADO_PELO_SANDBOX")
				continue
			}


			// Injeta o mock antes do código do usuário
			fullCode := matrixMock + "\n" + msgData.Payload

			tmpFile, err := os.CreateTemp("", "maker_script_*.py")
			if err != nil {
				sendMsg("stderr", "Erro interno: falha ao criar ambiente de simulação.")
				continue
			}

			if _, err := tmpFile.Write([]byte(fullCode)); err != nil {
				sendMsg("stderr", "Erro interno: falha ao gravar o script.")
				os.Remove(tmpFile.Name())
				continue
			}
			tmpFile.Close()

			// Nota: Roda no Docker com limites estritos (SPEC-005-A) e timeout rígido de 30 segundos
			ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
			// Guardamos a função cancel na goroutine de limpeza abaixo para evitar leak
			cmd := exec.CommandContext(ctx, "docker", "run",
				"--rm",
				"--network=none",
				"--memory=64m",
				"--cpus=0.5",
				"--pids-limit=32",
				"--read-only",
				"--tmpfs=/tmp:size=10m",
				"--user=65534:65534",
				"-i",
				"-v", fmt.Sprintf("%s:/app/code.py:ro", tmpFile.Name()),
				"maker-sandbox:latest",
				"python3", "-u", "/app/code.py",
			)
			cmd.Env = append(os.Environ(), "PYTHONIOENCODING=utf-8")

			stdout, _ := cmd.StdoutPipe()
			stderr, _ := cmd.StderrPipe()
			stdin, _ := cmd.StdinPipe()

			c.ActiveCmd = cmd
			c.ActiveStdin = stdin

			if err := cmd.Start(); err != nil {
				sendMsg("stderr", "Falha ao iniciar o motor de simulação segura (Docker).")
				os.Remove(tmpFile.Name())
				c.ActiveCmd = nil
				c.ActiveStdin = nil
				continue
			}

			// Lê stdout e stderr em goroutines separadas.
			// [GPIO_ACTION] → evento digital de saída do componente
			// [PWM_ACTION]  → evento PWM/contínuo (brilho, velocidade)
			// Demais linhas → console do usuário (stdout/stderr)
			readPipe := func(pipe io.ReadCloser, isError bool) {
				scanner := bufio.NewScanner(pipe)
				for scanner.Scan() {
					line := scanner.Text()
					fmt.Printf("[PYTHON]: %s\n", line)

					if strings.HasPrefix(line, "[GPIO_ACTION]:") || strings.HasPrefix(line, "[PWM_ACTION]:") {
						sendMsg("gpio_update", line)
					} else {
						status := "stdout"
						if isError {
							status = "stderr"
						}
						sendMsg(status, line)
					}
				}
			}

			var wg sync.WaitGroup
			wg.Add(2)

			go func() { defer wg.Done(); readPipe(stdout, false) }()
			go func() { defer wg.Done(); readPipe(stderr, true) }()

			// Goroutine de limpeza: aguarda pipes fecharem, limpa estado e arquivo temporário
			go func() {
				defer cancel()
				wg.Wait()
				cmd.Wait()
				os.Remove(tmpFile.Name())
				c.ActiveCmd = nil
				c.ActiveStdin = nil
				fmt.Println("✅ [GO]: Processo Python finalizado e ambiente limpo.")
				sendMsg("finished", "EXECUÇÃO_CONCLUÍDA")
			}()
		}
	}
}

// ============================================================
// PUMP DE ESCRITA — Drena o canal Send para o WebSocket
// ============================================================

func (c *Client) writePump() {
	defer c.Conn.Close()
	for message := range c.Send {
		c.Conn.WriteMessage(websocket.TextMessage, message)
	}
}

// ============================================================
// ENTRY POINT — Upgrade HTTP → WebSocket e registra o client
// ============================================================

func ServeWs(hub *Hub, w http.ResponseWriter, r *http.Request) {
	conn, err := upgrader.Upgrade(w, r, nil)
	if err != nil {
		log.Println("Erro no Upgrade WebSocket:", err)
		return
	}
	client := &Client{Hub: hub, Conn: conn, Send: make(chan []byte, 256)}
	client.Hub.Register <- client
	go client.writePump()
	go client.readPump()
}
