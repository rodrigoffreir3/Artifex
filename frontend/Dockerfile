# Estágio de Build
FROM node:20-alpine AS builder

WORKDIR /app

# Copia arquivos de dependência
COPY package*.json ./
RUN npm ci

# Copia o código fonte e compila para produção
COPY . .
RUN npm run build


# Estágio de Execução (Nginx)
FROM nginx:1.25-alpine

# Copia os arquivos compilados para a pasta pública do Nginx
COPY --from=builder /app/dist /usr/share/nginx/html

# Copia uma configuração simples do Nginx para SPAs
COPY nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
