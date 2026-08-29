# SPEC-008 — Banco: Supabase (Postgres gerenciado, free tier)

> **Status**: ✅ CONCLUÍDA
> **Evidência**: Implementado em `brain/simulation_gateway.py` (conexão Supabase/PostgreSQL com `DATABASE_URL` e `NullPool` anti-exaustão de conexões + fallback SQLite local) e `models.py`.
> **Prioridade**: P1
> **Branch**: `spec/008-supabase`
> **Princípios em foco**: P-3, P-4, P-6

## Contexto

Decisão tomada: uso pessoal, sem VPS 24/7, sem Docker de banco. Supabase
free tier dá Postgres 15 gerenciado, painel de administração e backup
automático sem custo. SQLite continua servindo para dev totalmente offline.

## Não-objetivos

- Não usar recursos exclusivos do Supabase (Auth, Storage, Realtime,
  Edge Functions) — usamos **só o Postgres** via connection string. Motivo
  (P-6): acoplar a plataforma inteira quando só precisamos do banco é
  complexidade não justificada. Auth já é JWT próprio (D-006).
- Não migrar dados existentes — não há dados de produção relevantes ainda.
- Não implementar Alembic — `db.create_all()` cobre o caso atual.

## Requisitos funcionais

### RF-1 — Dois modos de banco (mesma lógica de sempre)

```python
# brain/simulation_gateway.py
import os

DATABASE_URL = os.environ.get("DATABASE_URL")
if DATABASE_URL:
    app.config["SQLALCHEMY_DATABASE_URI"] = DATABASE_URL
else:
    basedir = os.path.abspath(os.path.dirname(__file__))
    db_path = os.path.join(basedir, '..', 'instance', 'maker.db')
    app.config["SQLALCHEMY_DATABASE_URI"] = f"sqlite:///{db_path}"
```

### RF-2 — Pooler do Supabase exige NullPool

O Supabase expõe dois endpoints: conexão direta (porta 5432) e pooler em
modo transaction (porta 6543, via PgBouncer). Para uso pessoal com poucas
conexões simultâneas, **conexão direta é suficiente e mais simples** (P-1) —
mas se o Rodrigo optar pelo pooler (ex: ambiente serverless futuro), o
SQLAlchemy precisa desabilitar prepared statements:

```python
# Se DATABASE_URL apontar para o pooler (porta 6543):
if DATABASE_URL and ":6543" in DATABASE_URL:
    app.config["SQLALCHEMY_ENGINE_OPTIONS"] = {
        "poolclass": NullPool,
        "connect_args": {"prepare_threshold": None},  # psycopg3
    }
```

Documentar essa armadilha no `.env.example` — é a causa mais comum de erro
silencioso ("prepared statement already exists") ao usar pooler (viola P-7
se não for alertado).

### RF-3 — `circuit_data` como JSONB

```python
# models.py — já está correto, apenas confirmar
circuit_data = db.Column(db.JSON, nullable=True)
```

SQLAlchemy mapeia `JSON` para `JSONB` automaticamente em dialeto PostgreSQL.

### RF-4 — requirements.txt

```
psycopg[binary]==3.1.*
```

### RF-5 — `.env.example` documentado

```bash
# Dev local — deixe em branco para usar SQLite automaticamente
# DATABASE_URL=

# Supabase (produção pessoal) — pegue em Project Settings > Database > Connection String
# Use a conexão DIRETA (porta 5432), não o pooler, a menos que saiba o motivo (ver SPEC-008)
DATABASE_URL=postgresql+psycopg://postgres:[SENHA]@db.[PROJETO].supabase.co:5432/postgres

JWT_SECRET=gere-com: python3 -c "import secrets; print(secrets.token_hex(32))"
CORS_ORIGINS=http://localhost:5173
AST_GUARD_PATH=/caminho/absoluto/para/brain/ast_guard.py
```

### RF-6 — Script de smoke test (falha alto — P-7)

```python
# scripts/test_db_connection.py
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))
from brain.simulation_gateway import app, db
from sqlalchemy import text

with app.app_context():
    try:
        db.session.execute(text('SELECT 1'))
        print(f"✅ Banco conectado: {db.engine.url.render_as_string(hide_password=True)}")
    except Exception as e:
        print(f"❌ Falha de conexão: {e}")
        sys.exit(1)  # falha alto — P-7, nunca silenciar
```

## Critérios de aceitação

### CA-1 — Dev sem DATABASE_URL usa SQLite

```gherkin
Given DATABASE_URL não está definida
When python3 brain/simulation_gateway.py roda
Then Flask usa SQLite em instance/maker.db
And GET /components retorna 200
```

### CA-2 — Supabase configurado funciona

```gherkin
Given DATABASE_URL aponta para Supabase (conexão direta)
When python3 brain/simulation_gateway.py roda
Then Flask conecta no Postgres do Supabase
And GET /components retorna 200
And salvar um projeto grava circuit_data como JSONB
```

### CA-3 — Falha de conexão é ruidosa, não silenciosa (P-7)

```gherkin
Given DATABASE_URL malformada ou senha errada
When python3 scripts/test_db_connection.py roda
Then o script imprime o erro claramente
And termina com exit code 1 (nunca finge sucesso)
```

## Tasks

1. `chore(db): adiciona psycopg[binary] ao requirements.txt`
2. `feat(backend): DATABASE_URL seleciona SQLite vs Postgres`
3. `feat(backend): NullPool + prepare_threshold=None quando pooler (porta 6543) detectado`
4. `chore(docs): .env.example documentado com instrução Supabase`
5. `chore(scripts): cria scripts/test_db_connection.py com exit code correto`
6. `test(backend): CI roda smoke test em modo SQLite (não depende de Supabase real)`

## Validação

```bash
# Modo SQLite (default)
python3 brain/simulation_gateway.py &
curl -s http://localhost:5000/components | python3 -m json.tool

# Modo Supabase — após criar projeto free em supabase.com e copiar a connection string
export DATABASE_URL="postgresql+psycopg://postgres:SENHA@db.PROJETO.supabase.co:5432/postgres"
python3 scripts/test_db_connection.py
python3 brain/simulation_gateway.py &
curl -s http://localhost:5000/components | python3 -m json.tool
```

## Definição de Pronto

- [ ] `DATABASE_URL` ausente → SQLite funcional
- [ ] `DATABASE_URL` do Supabase → conecta e opera
- [ ] `psycopg[binary]` no requirements.txt
- [ ] `.env.example` documentado, incluindo a armadilha do pooler
- [ ] `test_db_connection.py` falha alto e visível quando erra (P-7)
- [ ] CI passa em modo SQLite
- [ ] PR linkado a esta SPEC
