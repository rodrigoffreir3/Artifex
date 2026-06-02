FROM python:3.11-slim

WORKDIR /app

# Copia e instala as dependências
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Copia o código fonte do backend
COPY app.py models.py ./
COPY brain/ ./brain/

# Expõe a porta da API do gateway
EXPOSE 5000

# Executa o gateway de simulação
CMD ["python3", "brain/simulation_gateway.py"]
