# Testar as imagens de produção no computador

Este guia sobe o app do jeito que ele roda na produção ([ADR-0042](../adr/0042-hospedagem-em-vps.md)):
o Caddy serve o app em HTTPS e repassa `/api` para a API, tudo em containers. Serve para conferir uma
mudança no `web/Dockerfile`, no `web/Caddyfile` ou no `backend/Dockerfile` antes de lançar. No dia a
dia, use o [Rodar o projeto](rodar-o-projeto.md).

## Antes de começar

- Docker Desktop aberto e o banco local no ar (`docker compose up -d`, na raiz do repositório).
- O certificado do computador em `web/certificados/` (Parte 1 do guia
  [Abrir o app no celular](celular-com-https.md)). Ele precisa valer para `localhost`.

Os comandos são do PowerShell e rodam na raiz do repositório.

## 1. Montar as imagens

```powershell
docker build -t guarda-api ./backend
docker build -t guarda-web ./web
```

## 2. Subir a API

O primeiro trecho lê o `.env` sem mostrar as senhas na tela.

```powershell
Get-Content .env | Where-Object { $_ -match '^\s*[A-Z_]+=' } | ForEach-Object {
  $k, $v = $_ -split '=', 2
  Set-Variable -Name "env_$($k.Trim())" -Value $v.Trim().Trim('"')
}
$porta = if ($env_POSTGRES_PORT) { $env_POSTGRES_PORT } else { 5432 }

docker network create guarda-teste
docker run -d --rm --name guarda-api --network guarda-teste -m 1g `
  -e SPRING_DATASOURCE_URL="jdbc:postgresql://host.docker.internal:${porta}/${env_POSTGRES_DB}" `
  -e SPRING_DATASOURCE_USERNAME=guarda_app `
  -e SPRING_DATASOURCE_PASSWORD="$env_GUARDA_APP_PASSWORD" `
  -e SPRING_FLYWAY_USER="$env_POSTGRES_USER" `
  -e SPRING_FLYWAY_PASSWORD="$env_POSTGRES_PASSWORD" `
  guarda-api
```

## 3. Subir o app

```powershell
docker run -d --rm --name guarda-web --network guarda-teste -p 127.0.0.1:8443:443 `
  -v "${PWD}/web/certificados/certificado.pem:/certs/origem.pem:ro" `
  -v "${PWD}/web/certificados/chave.pem:/certs/origem.key:ro" `
  -e DOMINIO=localhost `
  -e ENDERECO_DA_API=guarda-api:8080 `
  -e PROXIES_CONFIAVEIS=private_ranges `
  -e HSTS="max-age=0" `
  guarda-web
```

As quatro variáveis existem só para o teste. Na produção valem os padrões do `Caddyfile`: o domínio do
app, só conexões do Cloudflare e o navegador preso ao HTTPS por um ano. Com `HSTS="max-age=0"` o
navegador não passa a exigir HTTPS no `localhost`, o que atrapalharia o `npm run dev`.

## 4. Conferir

1. `docker ps`: os dois containers ficam `(healthy)` em até um minuto e meio.
2. Abra <https://localhost:8443>, entre, lance e veja o Mês. No **Console** do navegador (F12) não pode
   aparecer erro com "Content Security Policy".
3. Os cabeçalhos: `curl.exe -k -I https://localhost:8443`. Devem aparecer
   `content-security-policy`, `strict-transport-security`, `x-content-type-options`,
   `x-frame-options`, `referrer-policy` e `permissions-policy`, e **não** pode aparecer `server`.
4. A recusa de quem não vem do Cloudflare: pare o app (`docker stop guarda-web`) e suba de novo sem a
   linha do `PROXIES_CONFIAVEIS`. O mesmo `curl.exe` tem que falhar, sem resposta.

Se o app não subir, `docker logs guarda-web` e `docker logs guarda-api` dizem o motivo.

## 5. Encerrar

```powershell
docker stop guarda-web guarda-api
docker network rm guarda-teste
```
