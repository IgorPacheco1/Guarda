# Imagem do app do Guardá para a produção (ADR-0042, #358): o PWA já montado, servido pelo Caddy.
#
# Duas etapas:
# 1. "build": instala as dependências e monta o app. Os testes e o lint rodam no CI, antes do merge.
# 2. "execucao": só o Caddy, o Caddyfile e os arquivos prontos. Sem Node e sem código-fonte.
#
# Construir (na raiz do repositório):  docker build -t guarda-web ./web
# Rodar no computador: docs/guias/testar-a-imagem-de-producao.md

# ---------- 1. build ----------
# A mesma versão do Node do .nvmrc e do CI.
FROM node:26-slim AS build
WORKDIR /app

# Primeiro só as dependências: se o código mudar e o package-lock.json não, o Docker reaproveita
# esta camada e não baixa tudo de novo.
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY . .
RUN npm run build

# ---------- 2. execução ----------
FROM caddy:2.11-alpine AS execucao

# Liga a imagem ao repositório no GitHub (o pacote do GHCR aparece na página do repositório).
LABEL org.opencontainers.image.source="https://github.com/IgorPacheco1/Guarda" \
      org.opencontainers.image.title="guarda-web" \
      org.opencontainers.image.description="App do Guardá (PWA) servido pelo Caddy" \
      org.opencontainers.image.licenses="PolyForm-Noncommercial-1.0.0"

COPY Caddyfile /etc/caddy/Caddyfile
COPY --from=build /app/dist /srv

# Roda sem root. É por número porque a chave do certificado, montada de fora em /certs, precisa ser
# legível por este usuário: no servidor, o dono dela tem que ser o 1000.
RUN chown -R 1000:1000 /data /config
USER 1000:1000

EXPOSE 80 443

# Endereço que só existe dentro do container (ver o Caddyfile).
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD ["wget", "-q", "-O", "/dev/null", "http://127.0.0.1:2080/saude"]
