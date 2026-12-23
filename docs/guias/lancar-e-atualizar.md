# Lançar uma versão e atualizar o servidor

São dois momentos separados ([ADR-0042](../adr/0042-hospedagem-em-vps.md)). **Lançar** publica as imagens
Docker da versão. **Atualizar** coloca essa versão no ar, e só acontece quando alguém faz isso no
servidor.

## 1. Lançar

Com o PR de revisão da versão no `main` (a versão nova no `backend/pom.xml` e no `web/package.json`, e a
seção dela no CHANGELOG), no computador:

```powershell
git switch main
git pull
git tag -a v1.0.0 -m "v1.0.0"
git push origin v1.0.0
```

A tag dispara o workflow **Publicar imagens** (aba **Actions** no GitHub). Ele confere se a tag está na
`main` e se bate com a versão dos dois arquivos, monta as imagens `guarda-api` e `guarda-web` e publica no
GHCR com o número da versão. Leva uns 10 minutos.

- **Erro na conferência da tag:** apague a tag (`git push origin :v1.0.0` e `git tag -d v1.0.0`), corrija e
  crie de novo.
- **Falha ao baixar dependências:** costuma ser passageira. Use **Re-run failed jobs**.

Depois, publique a release no GitHub com o texto do CHANGELOG.

## 2. Atualizar o servidor

No servidor, na pasta onde está o `compose.prod.yaml`:

1. **Faça um backup** com `docker/backup/fazer-backup.sh`. É ele que permite voltar atrás se a versão nova
   mudar o banco.
2. Se o `compose.prod.yaml` mudou desde a versão que está no ar, baixe o da versão nova:

   ```bash
   curl -fsSLO https://raw.githubusercontent.com/IgorPacheco1/Guarda/v1.0.0/compose.prod.yaml
   ```

3. Troque a versão no `.env` (sem o "v"): `GUARDA_VERSAO=1.0.0`.
4. Baixe as imagens e atualize:

   ```bash
   docker compose -f compose.prod.yaml pull
   docker compose -f compose.prod.yaml up -d --wait
   ```

   O `--wait` só termina quando tudo está saudável. A API fica fora do ar por alguns segundos, enquanto
   sobe; quem tem o app instalado continua conseguindo abri-lo.

5. Abra o app, entre e faça um lançamento.

## 3. Voltar atrás

Coloque a versão anterior em `GUARDA_VERSAO` e repita o passo 4. As imagens antigas continuam no GHCR.

As mudanças do banco (migrations) **não** são desfeitas. Antes de voltar, veja no CHANGELOG se a versão nova
mudou o banco: se ela só criou tabelas ou colunas, a versão anterior costuma funcionar com elas. Se apagou
ou transformou dados, [restaure](backup-e-restauracao.md) também o backup do passo 1. O que foi lançado
depois dele se perde.

## 4. Limpar

As imagens antigas ocupam espaço. Depois de alguns dias com a versão nova estável:

```bash
docker image prune -a
```

Ele só apaga imagens que nenhum container usa. **Nunca** rode `docker compose down -v` no servidor: o `-v`
apaga o banco.
