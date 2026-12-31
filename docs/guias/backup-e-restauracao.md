# Backup e restauração

Todo dia o servidor tira uma cópia do banco, criptografa e envia para fora dele
([ADR-0042](../adr/0042-hospedagem-em-vps.md)). Este guia mostra como instalar, conferir e restaurar.

- **Onde fica:** num armazenamento compatível com S3 (o projeto usa o Cloudflare R2), nas pastas `diario/`
  e `semanal/` (domingos). As cópias antigas são apagadas pelas regras do próprio armazenamento.
- **Quem consegue ler:** só quem tem a **chave privada**. O servidor tem apenas a chave pública, que tranca
  e não abre.
- **O que não vai:** as sessões. Depois de restaurar, todo mundo entra de novo.

> Sem a chave privada, nenhum backup pode ser aberto, nem por você. Guarde-a em dois lugares (por exemplo,
> no gerenciador de senhas e num pen drive) e nunca no servidor.

## 1. Criar a chave (uma vez, no computador)

```powershell
winget install FiloSottile.age
age-keygen -o chave-do-backup.txt
```

A linha `Public key: age1...` é a chave pública. O arquivo inteiro é a chave privada: guarde e apague do
computador.

## 2. Instalar no servidor

Na pasta onde está o `compose.prod.yaml`:

1. Instale o `age` e o `rclone` oficiais. **Não use os do Ubuntu 24.04** (`apt install age rclone`): são
   antigos, o `age` não aceita a chave criada na seção 1 (precisa da 1.3 ou mais nova), e o `rclone`
   registra erros ao enviar para o R2.

   ```bash
   cd /tmp
   curl -fsSLO https://github.com/FiloSottile/age/releases/download/v1.4.0/age-v1.4.0-linux-amd64.tar.gz
   tar xzf age-v1.4.0-linux-amd64.tar.gz
   sudo install -m 755 age/age age/age-keygen /usr/local/bin/
   curl -fsSLO https://downloads.rclone.org/rclone-current-linux-amd64.deb
   sudo apt install -y ./rclone-current-linux-amd64.deb
   ```

   As atualizações automáticas do sistema não alcançam essas duas: confira se há versão nova quando fizer
   o teste do mês (seção 3). Depois, volte para a pasta do `compose.prod.yaml`.
2. Baixe o script e o modelo da configuração, trocando `v1.0.0` pela versão no ar:

   ```bash
   mkdir -p docker/backup
   for arquivo in fazer-backup.sh backup.conf.exemplo; do
     curl -fsSL -o "docker/backup/$arquivo" "https://raw.githubusercontent.com/IgorPacheco1/Guarda/v1.0.0/docker/backup/$arquivo"
   done
   cp docker/backup/backup.conf.exemplo docker/backup/backup.conf
   chmod 700 docker/backup/fazer-backup.sh
   chmod 600 docker/backup/backup.conf
   ```

3. Configure a conexão com `rclone config`. Para o R2: nome `r2`, tipo `s3`, provedor `Cloudflare`, as duas
   chaves do token, região `auto` e o endpoint da conta. Use um token que só acesse o bucket do backup.
4. Preencha o `docker/backup/backup.conf` com `nano`.
5. Rode uma vez: `docker/backup/fazer-backup.sh`. Tem que terminar em `Backup pronto`. Confira o arquivo no
   armazenamento com `rclone ls r2:nome-do-bucket`.
6. Agende para todo dia às 3h com `crontab -e`, trocando `/pasta` pelo caminho completo. Sem a linha do
   `PATH`, o agendamento não encontra o `age`, que fica em `/usr/local/bin`:

   ```
   PATH=/usr/local/bin:/usr/bin:/bin
   0 3 * * * /pasta/docker/backup/fazer-backup.sh >> /pasta/docker/backup/backup.log 2>&1
   ```

No armazenamento, crie as regras que apagam as cópias antigas de `diario/` e `semanal/` e, se houver, uma
trava que impeça apagar as recentes: assim, nem quem invadir o servidor destrói os backups.

## 3. Conferir todo mês: restaurar no computador

Backup que nunca foi restaurado não é garantia de nada. No computador, com o Docker Desktop aberto, na raiz
do repositório:

1. Baixe o arquivo mais novo de `diario/` pelo painel do armazenamento e coloque a chave privada num arquivo
   temporário `chave-do-backup.txt`.
2. Abra o backup, trocando o nome do arquivo:

   ```powershell
   age -d -i chave-do-backup.txt -o guarda.dump guarda_2027-01-01_030000.dump.age
   ```

3. Suba um banco vazio, igual ao da produção, e restaure:

   ```powershell
   docker run -d --name restaura -e POSTGRES_DB=guarda -e POSTGRES_USER=guarda_admin -e POSTGRES_PASSWORD=teste -e GUARDA_APP_PASSWORD=teste -v "${PWD}/docker/postgres/criar-usuario-do-app.sh:/docker-entrypoint-initdb.d/criar-usuario-do-app.sh:ro" postgres:18-alpine
   Start-Sleep 15
   docker cp guarda.dump restaura:/tmp/guarda.dump
   docker exec restaura pg_restore -U guarda_admin -d guarda --exit-on-error /tmp/guarda.dump
   ```

   Sem mensagem nenhuma, deu certo.

4. Confira os números, que têm que fazer sentido para o app no ar:

   ```powershell
   docker exec restaura psql -U guarda_admin -d guarda -c "select (select count(*) from usuario) as pessoas, (select count(*) from transacao) as lancamentos, (select max(criado_em) from transacao) as ultimo"
   ```

5. **Antes de atualizar o servidor para uma versão que muda o banco**, ensaie aqui as migrations dela, com o
   repositório na versão nova. O Flyway confere as antigas e aplica só as que faltam:

   ```powershell
   docker run --rm --network container:restaura -v "${PWD}/backend/src/main/resources/db/migration:/flyway/sql:ro" flyway/flyway -url=jdbc:postgresql://localhost:5432/guarda -user=guarda_admin -password=teste migrate
   ```

   Tem que terminar em `Successfully applied`. Rode o passo 4 de novo: os números não podem mudar.

6. Apague tudo, porque são dados reais das pessoas:

   ```powershell
   docker rm -f -v restaura
   Remove-Item guarda.dump, guarda_*.dump.age, chave-do-backup.txt
   ```

## 4. Restaurar o servidor

Para um desastre: banco perdido, servidor novo ou uma versão que estragou os dados. **Tudo o que foi lançado
depois do backup se perde.**

1. No computador, baixe e abra o backup (passos 1 e 2 acima) e envie o `guarda.dump` para o servidor com
   `scp`. A chave privada não sai do computador.
2. Num servidor novo, suba primeiro a versão que estava no ar quando o backup foi feito, para criar o banco e
   os usuários dele.
3. No servidor, na pasta do `compose.prod.yaml`:

   ```bash
   docker compose -f compose.prod.yaml stop api
   docker compose -f compose.prod.yaml exec -T postgres sh -c 'dropdb --force -U "$POSTGRES_USER" --maintenance-db=postgres "$POSTGRES_DB" && createdb -U "$POSTGRES_USER" --maintenance-db=postgres "$POSTGRES_DB"'
   docker compose -f compose.prod.yaml exec -T postgres sh -c 'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --exit-on-error' < guarda.dump
   docker compose -f compose.prod.yaml up -d --wait
   rm guarda.dump
   ```

   A segunda linha **apaga o banco atual**. Se ele ainda abre, faça um backup antes.

4. Entre no app e confira. Quem excluiu a conta depois do backup volta a aparecer: exclua de novo.
