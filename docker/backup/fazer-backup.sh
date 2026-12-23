#!/usr/bin/env bash
# Backup do banco da produção (ADR-0042, #362). Roda no servidor, todo dia, pelo cron.
#
# 1. Tira uma cópia do banco com o pg_dump, com o app no ar.
# 2. Criptografa com o age antes de gravar em disco. No servidor só existe a chave pública, que
#    tranca e não abre: quem invadir o servidor ou o armazenamento não lê os backups.
# 3. Envia para fora do servidor: todo dia em diario/ e, aos domingos, também em semanal/. As cópias
#    antigas são apagadas pelas regras do armazenamento, e não por este script.
# 4. Avisa o monitor. Sem o aviso, o monitor manda um e-mail: um backup que parou não passa batido.
#
# Configuração: backup.conf, ao lado deste arquivo (modelo em backup.conf.exemplo).
# Como instalar, conferir e restaurar: docs/guias/backup-e-restauracao.md
set -euo pipefail
# Os arquivos criados aqui só podem ser lidos pelo dono.
umask 077

cd "$(dirname "$0")"
CONF="$PWD/backup.conf"
# Este script fica em docker/backup/, duas pastas abaixo do compose.prod.yaml.
cd ../..

erro() {
  echo "$(date '+%F %T') ERRO: $1" >&2
  exit 1
}

# Lê um valor do backup.conf sem executar o arquivo. O "tr" tira o \r de um arquivo salvo no Windows.
ler() { sed -n "s/^$1=//p" "$CONF" | tail -n 1 | tr -d '\r'; }

[ -f "$CONF" ] || erro "falta o arquivo $CONF."
CHAVE_PUBLICA=$(ler CHAVE_PUBLICA)
DESTINO=$(ler DESTINO)
AVISO_URL=$(ler AVISO_URL)
[[ "$CHAVE_PUBLICA" == age1* ]] || erro "CHAVE_PUBLICA precisa ser a chave pública do age (age1...)."
[ -n "$DESTINO" ] || erro "defina o DESTINO no backup.conf."

avisar() {
  # O aviso nunca derruba o backup: se ele não chegar, o monitor já alerta sozinho.
  if [ -n "$AVISO_URL" ]; then
    curl -fsS -m 10 --retry 3 -o /dev/null "$AVISO_URL$1" || echo "Aviso ao monitor não enviado." >&2
  fi
}

PASTA=$(mktemp -d)
ao_sair() {
  local codigo=$?
  rm -rf "$PASTA"
  if [ "$codigo" -ne 0 ]; then
    echo "$(date '+%F %T') Backup FALHOU." >&2
    avisar /fail
  fi
}
trap ao_sair EXIT

NOME="guarda_$(date +%Y-%m-%d_%H%M%S).dump.age"
ARQUIVO="$PASTA/$NOME"

# As sessões ficam de fora: não servem para nada depois de restaurar, e assim ninguém volta a estar
# logado por causa de um backup antigo. A estrutura das tabelas vai junto, só os dados não.
# As variáveis são as do container do banco, por isso as aspas simples.
# shellcheck disable=SC2016
docker compose -f compose.prod.yaml exec -T postgres sh -c \
  'exec pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --format=custom --exclude-table-data="spring_session*"' \
  < /dev/null | age --recipient "$CHAVE_PUBLICA" --output "$ARQUIVO"

# O token do armazenamento só enxerga o bucket do backup: sem esta opção, o rclone tentaria criá-lo.
enviar() { rclone copyto --s3-no-check-bucket "$ARQUIVO" "$DESTINO/$1/$NOME"; }

enviar diario
if [ "$(date +%u)" -eq 7 ]; then
  enviar semanal
fi

echo "$(date '+%F %T') Backup pronto: $NOME ($(du -h "$ARQUIVO" | cut -f1))"
avisar ""
