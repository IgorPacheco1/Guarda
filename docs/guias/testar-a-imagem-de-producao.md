# Testar a produção no computador

Este guia sobe o Guardá do jeito que ele roda na produção ([ADR-0042](../adr/0042-hospedagem-em-vps.md)),
com o [`compose.prod.yaml`](../../compose.prod.yaml): o Caddy serve o app em HTTPS e repassa `/api` para
a API, que fala com um PostgreSQL que ninguém de fora alcança. Serve para conferir uma mudança no
compose, no `Caddyfile` ou nos `Dockerfile` antes de lançar. No dia a dia, use o
[Rodar o projeto](rodar-o-projeto.md).

O [`compose.prod.teste.yaml`](../../compose.prod.teste.yaml) ajusta só o que muda no computador: monta as
imagens a partir do código, usa o certificado local e abre o app na porta 8443. O banco deste teste é
**novo e separado** do banco do desenvolvimento, que não é tocado.

## Antes de começar

- Docker Desktop aberto.
- O arquivo `.env` na raiz do repositório (o mesmo do desenvolvimento).
- O certificado do computador em `web/certificados/` (Parte 1 do guia
  [Abrir o app no celular](celular-com-https.md)). Ele precisa valer para `localhost`.

Os comandos são do PowerShell e rodam na raiz do repositório, todos na mesma janela.

## 1. Subir

```powershell
$env:GUARDA_VERSAO = "teste"
docker compose -f compose.prod.yaml -f compose.prod.teste.yaml up -d --build
```

Na primeira vez leva alguns minutos, para montar as duas imagens.

## 2. Conferir

1. A situação dos três serviços:

   ```powershell
   docker compose -f compose.prod.yaml -f compose.prod.teste.yaml ps
   ```

   Em até um minuto e meio, os três ficam `(healthy)`. Na coluna **PORTS**, só o `web` tem um endereço
   (`127.0.0.1:8443->443/tcp`): o banco e a API não ficam abertos.

2. Abra <https://localhost:8443> e **crie uma conta** (o banco começa vazio). Nenhum e-mail sai do
   computador: o link de confirmação aparece no log da API.

   ```powershell
   docker compose -f compose.prod.yaml -f compose.prod.teste.yaml logs api | Select-String "confirmar-email#"
   ```

   Abra o link, confirme, entre, lance e veja o Mês. No **Console** do navegador (F12) não pode aparecer
   erro com "Content Security Policy".

   O cadastro passa pela proteção contra robôs com as chaves de teste do Cloudflare, que sempre aprovam (é
   preciso internet). Para ver a tela pedindo um toque, troque o `TURNSTILE_SITE_KEY` do
   `compose.prod.teste.yaml` por `3x00000000000000000000FF`, suba de novo e não faça commit da troca.

3. O banco não tem saída para a internet:

   ```powershell
   docker compose -f compose.prod.yaml -f compose.prod.teste.yaml exec postgres wget -T 5 -O- https://example.com
   ```

   Tem que falhar (`bad address` ou `timed out`).

4. Os cabeçalhos: `curl.exe -k -I https://localhost:8443`. Devem aparecer
   `content-security-policy`, `strict-transport-security`, `x-content-type-options`,
   `x-frame-options`, `referrer-policy` e `permissions-policy`, e **não** pode aparecer `server`.

5. Os dados sobrevivem a uma atualização: rode o `up -d --build` de novo com `--force-recreate` no fim e
   confira que a conta e o lançamento continuam lá.

6. Os limites contam cada pessoa, e não o Caddy. Aqui o seu computador faz o papel do Cloudflare e
   inventa dois endereços:

   ```powershell
   1..121 | ForEach-Object { curl.exe -sk -o NUL -w "%{http_code} " -H "CF-Connecting-IP: 203.0.113.7" https://localhost:8443/api/v1/auth/csrf }
   curl.exe -sk -o NUL -w "%{http_code}" -H "CF-Connecting-IP: 203.0.113.8" https://localhost:8443/api/v1/auth/csrf
   ```

   O primeiro endereço recebe `200` e termina em `429` (o limite é de 120 por minuto). O segundo,
   logo em seguida, recebe `200`.

Se algo não subir, o motivo aparece em:

```powershell
docker compose -f compose.prod.yaml -f compose.prod.teste.yaml logs api web postgres
```

## 3. Encerrar

```powershell
docker compose -f compose.prod.yaml -f compose.prod.teste.yaml down -v
```

O `-v` apaga também o banco **deste teste**. No servidor, nunca use o `-v`: ele apagaria os dados de
verdade.
