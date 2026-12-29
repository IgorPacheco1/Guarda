# ADR-0042: Hospedagem da produção em uma VPS

- **Status:** Aceita
- **Data:** 2026-12-17

## Contexto

O Guardá vai para o ar pela primeira vez no M11 (v1.0.0), no domínio `guaraapp.com.br`. Até aqui o
app só existe na demonstração do GitHub Pages (ADR-0030).

O plano anterior, registrado no roadmap quando a Produção ainda era o M7, era o Cloud Run em São Paulo
com o banco no Neon. O spike #224 mostrou que o gargalo do backend é só a CPU na subida do Spring:
com 0,1 de CPU ele leva 91 s para subir, e com 1 CPU, 7,7 s. Num serviço que desliga quando não há
uso, cada "acordar" cobra essa espera da pessoa, e o Neon grátis também desliga o banco depois de
alguns minutos parado. O risco de custo também pesava: o pior caso estimado no Cloud Run, sob ataque o
mês inteiro, passava de US$ 170.

Além disso, o M12 (Telegram) precisa de um processo sempre ligado para o bot, e o envio de e-mail
(ADR-0043) precisa de um servidor que fale com a internet.

Planejamento na #355. Os detalhes de operação do servidor (provedor, endereços,
acessos, regras de firewall, chaves) **não** ficam neste repositório, que é público: aqui ficam as
decisões e os arquivos sem segredos.

## Decisão

### Onde roda

1. Uma **VPS no Brasil** (perto das pessoas e sem transferência internacional dos dados principais),
   com Ubuntu LTS, **sempre ligada**, com custo fixo mensal. O plano inicial tem 1 vCPU e 4 GB de
   memória, suficiente para o Spring, o PostgreSQL e o proxy; se faltar, sobe de plano sem mudar a
   arquitetura.
2. Tudo roda com **Docker Compose** (`compose.prod.yaml`), em três serviços:
   - `web`: **Caddy** com os arquivos do PWA. Termina o HTTPS, coloca os cabeçalhos de segurança e
     repassa `/api` para a API.
   - `api`: a imagem do backend.
   - `postgres`: **PostgreSQL 18** com volume próprio, numa rede interna sem saída para a internet e
     **sem porta publicada**. Os dois usuários do banco continuam como no ADR-0034.
3. **Mesma origem:** o PWA e a API ficam no mesmo domínio. Sem CORS, e o cookie da sessão continua
   `SameSite=Strict` (ADR-0020). O repasse pelo Caddy, na mesma máquina, não acrescenta atraso perceptível
   (o problema medido antes era o repasse de um site estático externo).

### Na frente do servidor

4. **Cloudflare (plano grátis)** cuida do DNS e fica como proxy na frente do domínio: esconde o endereço
   do servidor e segura enxurradas de acesso antes de elas chegarem à VPS.
5. Entre o Cloudflare e o servidor, HTTPS com o **certificado de origem do Cloudflare**, no modo que
   confere o certificado ("Full (strict)").
6. O Caddy **recusa conexões que não vêm do Cloudflare** e lê o IP real da pessoa no cabeçalho do
   Cloudflare. A API lê o IP real que o Caddy repassa (`server.request.header.forwarded.strategy`),
   confiando só em redes privadas, como a do Docker. Assim os limites por IP (ADR-0022 e ADR-0035)
   contam cada pessoa, e não o proxy.
7. O firewall do servidor só deixa entrar SSH (só por chave) e HTTP/HTTPS.

### Como uma versão chega ao servidor

8. Ao publicar uma tag `v*`, o GitHub Actions monta as imagens `guarda-api` e `guarda-web` e publica no
   **GHCR**, com a tag da versão (sem `latest`). As imagens são **públicas**: não carregam segredo
   nenhum, e o servidor baixa sem precisar de token.
9. O **deploy é manual** e só acontece a cada release: no servidor, troca a versão no `.env`, baixa as
   imagens e recria os serviços. Voltar uma versão é o mesmo caminho com a versão anterior.
10. Os segredos (senhas do banco, chave da Brevo, chaves do backup) existem só num `.env` no servidor,
    nunca no Git. O repositório tem um `.env.prod.example` só com os nomes das variáveis.

### Backup

11. **`pg_dump` diário**, criptografado no próprio servidor com `age` antes de sair (só a chave
    **pública** fica no servidor), guardado fora da VPS no **Cloudflare R2**, com cópias diárias e
    semanais apagadas sozinhas depois de alguns dias. Um monitor externo avisa se o backup não rodar.
12. O backup só conta como pronto depois de um **teste de restauração** num banco vazio, feito antes da
    v1.0.0 e repetido de tempos em tempos (guia em `docs/guias`).

## Alternativas consideradas

- **Cloud Run + Neon (o plano anterior):** custo provavelmente zero com pouco uso, mas a pessoa espera
  o Spring subir quando o serviço está parado, o banco grátis também desliga, e o custo sob ataque
  não tem teto natural. Exigiria uma cadeia de alertas e corte automático só para conter o gasto.
- **PaaS grátis (Render e parecidos):** descartado no spike #224 (perto de 2 min para acordar) e sem
  região no Brasil.
- **Banco gerenciado (Neon, Supabase) com a API na VPS:** tira o trabalho de cuidar do banco, mas o
  plano grátis desliga e tem pouco espaço, e põe a rede entre a API e o banco. Fica como saída se
  cuidar do PostgreSQL pesar.
- **Kubernetes ou vários servidores:** muito mais do que um app com poucas pessoas precisa.
- **Deploy automático a cada merge:** levaria para o ar mudanças que ainda não viraram release. O
  autor prefere publicar só versões fechadas.
- **Servir o PWA de uma CDN e a API num subdomínio:** funciona, mas traz CORS, dois lugares para
  configurar e o atraso do repasse de site estático; na VPS o Caddy serve os dois de graça.

## Consequências

- Positivas:
  - O servidor fica sempre ligado: o Spring sobe uma vez por release e ninguém espera ele acordar.
  - Custo fixo e conhecido, sem conta surpresa por tráfego.
  - O mesmo servidor atende o bot do Telegram (M12) e o envio de e-mail.
  - Os cabeçalhos de segurança, o IP real e o backup testado (itens pendentes desde o M7) ficam
    num lugar só e versionados.
- Negativas / custos assumidos:
  - Cuidar do servidor passa a ser trabalho do autor: atualizações de segurança, firewall, espaço em
    disco, monitoramento e o backup.
  - Uma máquina só: se ela cair, o app cai até voltar. Aceito para o começo (o app funciona em parte
    sem internet, ADR-0041).
  - Os limites em memória (ADR-0035) continuam valendo por servidor; com mais de um, revisar.
  - O Cloudflare passa a ver o tráfego (é quem termina o HTTPS na borda): entra na política de
    privacidade como operador, junto com a Brevo e o R2.

## Notas

- **2026-12-29 (#395):** o bot do Telegram saiu dos planos, e o M12 passou a ser o cartão e a visão geral. A decisão da
  VPS não muda: os outros motivos continuam valendo.
