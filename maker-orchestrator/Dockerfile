FROM golang:1.22-alpine AS builder

WORKDIR /app

# Copia dependências e código do orquestrador
COPY maker-orchestrator/go.mod maker-orchestrator/go.sum ./
RUN go mod download

COPY maker-orchestrator/main.go ./
COPY maker-orchestrator/hub/ ./hub/

# Compila o binário do orquestrador
RUN CGO_ENABLED=0 GOOS=linux go build -o maker-orchestrator main.go


FROM alpine:3.19

WORKDIR /app

# Instala Python 3 e Docker CLI (necessário para executar o AST Guard e simular via Docker)
RUN apk add --no-cache python3 docker-cli

# Copia o binário compilado
COPY --from=builder /app/maker-orchestrator .

# Copia o script do AST Guard do Python
COPY brain/ast_guard.py ./brain/ast_guard.py

# Define o caminho dinâmico para o AST Guard
ENV AST_GUARD_PATH=/app/brain/ast_guard.py

EXPOSE 8080

CMD ["./maker-orchestrator"]

