# Changelog

Todas as mudanças relevantes deste projeto são documentadas aqui.

O formato segue o [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/) e o
projeto adota [Versionamento Semântico](https://semver.org/lang/pt-BR/).
Até a `0.12.0`, a API podia mudar sem aviso. A partir da `1.0.0`, o que deixar de ser compatível muda o
primeiro número da versão.

## [Não lançado]

### Adicionado
- Guardar e retirar nas metas (#445): com prazo, guardar o valor do mês é um toque só; outro valor ou outro dia abre uma
  folha, e dá para desfazer. Ao chegar no valor, o app comemora. O Mês mostra quanto foi guardado, fora do saldo, para
  quem tem metas. O Guardá só anota: quem move o dinheiro é a pessoa.
- Metas em Planejar (#444): criar uma meta só com o nome e o valor ou, se a pessoa quiser, com ícone, cor e prazo. O app
  mostra quanto já foi guardado, quanto falta e quanto guardar por mês para chegar no prazo. Dá para editar, arquivar e
  excluir. O olho de Planejar passa para o topo e vale para a tela toda.
- Metas de economia na API (#443): criar, guardar, retirar e desfazer, com quanto falta e, para quem tem prazo, quanto
  guardar por mês. Guardar não é gasto e não muda o saldo do mês.
- Avisos do orçamento (#441): ao lançar uma despesa, a confirmação mostra quanto ainda resta no limite da categoria, ou
  quanto passou. O Mês avisa quando uma categoria chega a 80% do limite, e em Categorias a barra passa a ser a do limite.
  Para quem não definiu limites, nada muda.
- Planejar (#440), por um botão no Mês: o orçamento do mês, com um limite por categoria, quanto já foi gasto e quanto
  ainda resta. Ao escolher o limite, o app mostra quanto a pessoa gastou na categoria nos últimos meses. Num mês que já
  acabou, dá para ver como ficou.
- Orçamento por categoria na API (#439): um limite de gasto que vale todo mês até mudar, quanto resta em cada categoria e
  o aviso de que está perto (80%) ou passou. Mudar o limite não altera os meses passados.

## [1.1.0] - 2027-01-01

Cartão e visão geral (M12): cartão de crédito com parcelas e faturas, a soma de todos os meses, o gráfico que responde ao
toque, contas com data para acabar e uma apresentação das funções. O banco ganha três tabelas e uma coluna; nada do que já
existe muda.

### Adicionado
- Apresentação das funções (#433): cinco passos curtos, com exemplos do app, na primeira vez que a pessoa abre o app
  neste aparelho; dá para pular. Quem já usa também vê uma vez e, nas próximas versões, só o que for novo. Na Conta,
  "O que o Guardá faz" lista todas as funções e deixa rever a apresentação.
- Cartão na exportação, no PDF e na política de privacidade (#412): o .zip traz `cartoes.csv` e `faturas_pagas.csv`, e o
  `transacoes.csv` ganha o cartão, a parcela e a fatura, no fim de cada linha. O PDF do mês mostra a parcela ao lado da
  descrição. A política de privacidade diz o que o app guarda do cartão e o que ele nunca pede.
- Cartão sem internet (#411): a compra no cartão, à vista ou parcelada, fica guardada no aparelho e é enviada quando a
  conexão volta, uma vez só. No Mês, ela aparece como "Aguardando envio", com a parcela de cada mês. Os cartões e as
  faturas entram na cópia criptografada, para ver sem internet; marcar como paga, cadastrar e editar pedem conexão.
- Importar a fatura para um cartão (#410): antes do arquivo, quem tem cartão diz se ele é da conta ou de qual cartão, e
  de que mês. "Parcela 2/10" é reconhecida, sem criar as outras parcelas. A compra que já estava no app fora do cartão
  passa para ele, em vez de entrar de novo, e o pagamento da fatura chega desmarcado, com o motivo, na fatura e no
  extrato da conta. Dá para começar pela tela da fatura.
- Faturas junto das contas (#409): bloco "Cartões" no Mês, e a fatura entre as próximas contas, na lista e no calendário
  das Contas, com o aviso de atrasada, hoje ou amanhã. Tocar abre a tela da fatura: por ali não existe "Pagar", que
  criaria um segundo gasto. Em "Adicionar ao calendário", cada cartão é um lembrete mensal no dia do vencimento.
- Tela da fatura (#408): datas, total, situação e compras de cada mês, com setas para passar de uma fatura para outra.
  "Marcar como paga" é um toque, não muda o saldo e dá para desfazer. Se entrar uma compra depois, a tela avisa que o
  total mudou. Abre tocando no cartão, em Conta › Cartões de crédito.
- Lançar no cartão (#407): quem tem cartão vê "Como você pagou?" no Lançar, com as parcelas de 1 a 24, o valor de cada
  uma e a fatura em que entra. O app lembra a última forma usada. Na lista do Mês e na Busca, a compra mostra o cartão
  e a parcela ("2 de 10"), e a Busca filtra por cartão. Ao editar, dá para mudar só a parcela ou a compra inteira, e
  trocar de cartão ou de fatura. A API traz `cartao` em cada lançamento e aceita o filtro `cartaoId`.
- Cartões (#406), em Conta › Cartões de crédito: quanto vence no mês somando os cartões e, em cada um, a situação da
  fatura e o limite usado. O cadastro pede só o apelido, a cor e as duas datas, e mostra em que fatura entraria uma
  compra de hoje. Dá para arquivar e, sem compras, excluir.
- API: `/api/v1/cartoes` (#403) cadastra os cartões de crédito, com apelido, cor, dias de fechamento e de vencimento e
  limite opcional. O número do cartão nunca é pedido, e o apelido recusa um. Cartão com compras não é excluído, só
  arquivado.
- API: compras no cartão (#404), à vista ou em até 24 vezes. Cada parcela é um lançamento no seu mês, e a compra já
  entra na fatura certa pelo dia do fechamento, com a opção de passar para a anterior ou a próxima. O estorno é uma
  receita no cartão. Dá para mexer só numa parcela ou na compra inteira.
- API: faturas do cartão (#405), com fechamento, vencimento, total, situação e compras. Marcar como paga não cria
  lançamento nem muda o saldo, e uma fatura que muda depois de paga avisa. A lista de cartões traz a fatura a pagar, a
  aberta e o limite usado.
- Importar extrato (#401): "Como baixar o extrato do seu banco", com o passo a passo do Nubank, do Inter e do Itaú
  tirado da ajuda oficial de cada um, com o link e a data em que foi conferido. Para os outros, os passos gerais.
- Visão geral (#399), aberta por um botão no Mês: quanto sobrou, recebeu e gastou em 6 meses, no ano ou desde o
  começo, a média por mês, o mês mais caro, o gráfico mês a mês e os gastos por categoria. Sem internet, soma os
  meses guardados no aparelho e avisa quais são.
- API: `GET /api/v1/resumo/mensal` (#398) dá as receitas, as despesas e o saldo de cada mês de um período de até
  120 meses, com zero nos meses sem lançamento. Sem a data inicial, começa no primeiro lançamento da pessoa. É a
  base da Visão geral.
- Contas (#400): a conta de todo mês pode ter data para acabar, de 2 a 120 meses (academia, curso). O formulário
  mostra quando vence a última e quanto dá no total, a lista diz "Todo mês, 3 de 12", e o calendário do aparelho
  para no último mês. As contas que já existem continuam sem fim.

### Alterado
- Gasto por dia (#397): tocar numa barra ou arrastar o dedo mostra o dia e o valor, com um link para as
  despesas dele. Pelo teclado, as setas trocam o dia. O valor da média fica junto da linha tracejada, e o
  eixo mostra mais dias.

### Corrigido
- Contas (#413): das 21h à meia-noite, uma conta que vencia hoje já aparecia como atrasada, e ficava de fora do arquivo do
  calendário. O servidor usava o dia em UTC; agora, usa o de Brasília em tudo.
- "Sem o lançamento aguardando envio", no quadro do saldo, tinha pouco contraste no tema escuro (#411).
- A faixa "Sem internet" podia ficar presa no Mês depois que a conexão voltava, e as próximas contas continuavam vindo da
  cópia do aparelho (#409).
- Demonstração (#399): tocar numa categoria abre a Busca só com os lançamentos dela. Antes, vinham todos.
- Categorias: na grade "Sem movimento este mês", o nome das categorias criadas pela pessoa não quebra mais
  letra por letra. Quando falta espaço ao lado do nome, os botões de editar e excluir ficam embaixo dele.

### Segurança
- Atualizações do Dependabot, entre elas o Maven Wrapper 3.4.0, e o `glob` 15.0.20 no build do app (#413): o `npm audit` fica
  sem alertas. Nenhuma das falhas chegava ao app publicado.

## [1.0.0] - 2026-12-27

Produção (M11): o Guardá está no ar em [guaraapp.com.br](https://guaraapp.com.br). O servidor fica no
Brasil, com HTTPS, proteção contra robôs e backup diário criptografado. A conta nova só entra depois de
confirmar o e-mail, quem esqueceu a senha cria outra por um link, e o app ganhou a política de privacidade
e os termos de uso.

### Adicionado
- Política de privacidade e termos de uso (#367), em linguagem simples: quais dados o Guardá guarda, para
  quê, por quanto tempo, com quem são divididos e quais são os direitos da pessoa (LGPD). Abrem sem login,
  com links na tela de entrar, no cadastro e na Conta, e trazem o e-mail de contato do projeto.
- Proteção contra robôs no cadastro e no "esqueci a senha" (#366, ADR-0044), com o Cloudflare Turnstile. Na
  maioria das vezes ninguém percebe; quando ele pede um toque, a tela explica. Se o serviço não responder,
  o pedido é recusado, e entrar continua funcionando. A produção passa a exigir as variáveis
  `TURNSTILE_SITE_KEY` e `TURNSTILE_SECRET_KEY`, e a CSP libera só o endereço do Turnstile.
- "Esqueci a senha" (#365, ADR-0043): a pessoa recebe no e-mail um link para criar uma senha nova, válido
  por 30 minutos e uma vez só. Trocar por ele encerra todas as sessões da conta e manda um aviso por
  e-mail. O pedido responde igual tenha o e-mail conta ou não, com limite de 10 por hora por IP.
- Confirmação de e-mail no cadastro (#364, ADR-0043): a conta nova só entra depois que a pessoa abre o
  link que chegou no e-mail dela. O link vale por 24 horas e uma vez só, dá para pedir outro, e o banco
  guarda só o hash dele. Telas novas: "Confira seu e-mail" e a do link (confirmado, vencido, já usado).
- Envio de e-mails pela Brevo (#363, ADR-0043), base da confirmação de e-mail e do "esqueci a senha":
  modelo único em HTML e texto, envio em segundo plano, limite de 5 por hora para o mesmo endereço e
  falhas que vão para o log sem nenhum dado da pessoa. No desenvolvimento e nos testes, nada é enviado. A
  produção passa a exigir a variável `BREVO_API_KEY`.
- Backup diário do banco da produção (#362, ADR-0042): `docker/backup/fazer-backup.sh` tira a cópia com o
  app no ar, criptografa com uma chave que o servidor não consegue abrir, envia para fora dele e avisa um
  monitor, que alerta se o backup parar. As sessões ficam de fora. Guia para instalar, testar todo mês e
  restaurar em `docs/guias/backup-e-restauracao.md`.
- Imagens Docker publicadas a cada versão (#361, ADR-0042): a tag `v*` monta as imagens da API e do app e
  as guarda no GHCR, depois de conferir que a tag está na `main` e bate com a versão dos dois projetos.
  Guia novo para lançar, atualizar o servidor e voltar atrás em `docs/guias`.
- IP real de cada pessoa atrás do proxy (#360, ADR-0035): na produção, os limites de requisições, de
  cadastros e de tentativas de login contam a pessoa, e não o Caddy, que é o mesmo para todos. Um IP
  inventado no cabeçalho não engana o limite, e a leitura só vale para conexões de redes privadas.
- Compose de produção (#359, ADR-0042): `compose.prod.yaml` sobe o PostgreSQL, a API e o Caddy com um
  comando. O banco fica numa rede sem saída para a internet e sem porta publicada; memória e logs têm
  limite, e os containers rodam com o mínimo de permissões. As senhas vêm de um `.env` que só existe no
  servidor (modelo em `.env.prod.example`). O guia para testar no computador passou a usar o compose.
- Imagem Docker do app para a produção (#358, ADR-0042): o PWA servido pelo Caddy, em HTTPS e sem root,
  com `/api` repassado para a API no mesmo endereço. Só aceita conexões do Cloudflare e entrega à API o
  IP real da pessoa. Traz os cabeçalhos de segurança pendentes desde o M7 (CSP, HSTS,
  `Referrer-Policy`, `Permissions-Policy` e outros), inclusive nos erros, e o cache de cada tipo de
  arquivo. Guia para testar as imagens no computador em `docs/guias`.

### Alterado
- **API:** `POST /auth/cadastro` responde `204` sem corpo e não abre mais a sessão (#364). A resposta é a
  mesma se o e-mail já tem conta (antes, `409`): só o dono do e-mail recebe um aviso. `POST /auth/entrar`
  responde `403` a quem acerta a senha sem ter confirmado o e-mail.
- Imagem Docker da API pronta para a produção (#357, ADR-0042): Java 21 sobre o Ubuntu 24.04 com a
  versão fixada, ajustes da JVM para um container de 1 GB sempre ligado, porta fixa 8080, healthcheck
  pelo `/actuator/health` e etiquetas que ligam a imagem ao repositório. O Dependabot passa a
  acompanhar as imagens base.

### Corrigido
- Guia de backup (#368): o `age` e o `rclone` do Ubuntu 24.04 são antigos demais. O `age` não aceita o tipo
  de chave que a versão atual cria por padrão, e o `rclone` registrava erros ao enviar para o R2. O guia
  agora instala as versões oficiais, e o agendamento usa o `age` novo.

### Segurança
- Revisão do M11 (#368): no IPv6, os limites contam a rede inteira da conexão, e não cada endereço; trocar
  a senha invalida os links de "esqueci a senha" que ainda valiam; e os cadastros sem o e-mail confirmado
  são apagados depois de 7 dias.

## [0.12.0] - 2026-12-15

Offline seguro (M10): sem internet, dá para ver o Mês, a Busca e as Contas, a partir de uma cópia dos
últimos 12 meses guardada no aparelho e criptografada com uma chave que não sai dele. Uma faixa diz de
quando são os dados, e os lançamentos que ainda aguardam envio aparecem na lista do Mês, fora do
saldo. A cópia é apagada ao sair, quando a sessão termina e por uma tela nova, Conta › Dados neste
aparelho, onde também dá para desligar "Ver sem internet" num aparelho que não é seu.

### Adicionado
- Cópia dos dados para usar sem internet (#333, ADR-0041): `GET /api/v1/eu/copia-offline` entrega de uma
  vez os lançamentos dos últimos 12 meses (do 1º dia do mês, 11 meses atrás, até o fim do mês atual, no
  dia de Brasília), as categorias, as contas e os vencimentos até 3 meses à frente, já com a situação.
  Limitada a 30 por hora por pessoa (`guarda.limites.max-copias`); a 31ª responde `429` com
  `Retry-After`.
- Cópia criptografada no aparelho (#334, ADR-0041): o banco do app no navegador vai para a versão 3
  (sem perder a fila de lançamentos) e guarda a cópia em partes, uma por mês e uma com as contas,
  cifradas com AES-GCM e uma chave criada no aparelho que não pode ser lida nem exportada. Sair da
  conta apaga a cópia e a chave junto com o resto.
- Atualizar e apagar a cópia (#335, ADR-0041): o app baixa a cópia quando o servidor confirma a sessão
  (ao abrir, ao voltar a conexão e ao entrar) e pouco depois de lançar, editar, excluir, importar ou
  pagar, nunca duas vezes em menos de 2 minutos. Quando o servidor encerra a sessão, a cópia é apagada
  e a tela de entrar avisa; a fila de não enviados continua. Nada é guardado com "Ver sem internet"
  desligado (preferência do aparelho, que continua valendo depois de sair) nem na demonstração.
- Mês sem internet (#336, ADR-0041): quando a API não responde, o saldo, o resumo por categoria, o
  gasto por dia, a comparação com o mês anterior e a lista saem da cópia do aparelho, calculados com as
  mesmas regras do servidor (centavos inteiros, percentual com uma casa). A faixa "Sem internet · dados
  de hoje, 13:50" aparece no topo e some quando a conexão volta. As próximas contas aparecem sem o
  botão de pagar, e um mês fora da cópia mostra "Este mês não está no aparelho".
- Buscar sem internet (#338, ADR-0041): a Busca aplica os mesmos filtros da API (texto, tipo,
  categoria, valor e período) sobre os lançamentos guardados no aparelho e avisa qual período eles
  cobrem; um período que passa da cópia busca só na parte guardada. As categorias do filtro vêm da
  lista guardada no aparelho.
- Ver as contas sem internet (#339, ADR-0041): a lista e o calendário das Contas saem da cópia do
  aparelho, com a situação refeita pela data de hoje (uma conta que venceu desde a cópia aparece
  atrasada). Sem internet a tela é só para ver: criar, editar, pagar e "Adicionar ao calendário"
  somem até a conexão voltar. Um mês do calendário além da cópia avisa que não está no aparelho.
- Tela Conta › Dados neste aparelho (#340, ADR-0041): "Ver sem internet" (ligado por padrão;
  desligar apaga a cópia na hora), quando a cópia foi atualizada, o período e quantos lançamentos e
  contas ela tem, como os dados são protegidos e "Apagar dados deste aparelho", com confirmação, sem
  sair da conta nem mexer na fila. "Seus dados e privacidade" passou a falar da cópia.

### Alterado
- Lançamentos aguardando envio na lista do Mês (#337, ADR-0041): os da fila aparecem no dia deles,
  marcados com "Aguardando envio", com e sem internet, e continuam fora do saldo ("Sem os 2
  lançamentos aguardando envio"). Quando chegam ao servidor, viram lançamentos normais sem sumir
  da tela nem aparecer duas vezes. Recarregar a mesma lista mantém a antiga na tela até a nova chegar.

### Segurança
- `glob` do build do PWA no 14.0.9 (override do `workbox-build`, ADR-0015), corrigindo dois alertas
  moderados do Dependabot (GHSA-qxr8-q827-836c e GHSA-c6wh-w8c3-cv3g). Só afetava o build; o app no
  aparelho não usa o `glob`.

## [0.11.0] - 2026-12-08

Contas a pagar e a receber (M9): o app lembra o que vai vencer e o que vai entrar, e pagar ou receber
vira lançamento sem digitar de novo. As contas se repetem todo mês, todo ano ou em parcelas, e os
vencimentos são calculados pela regra. Na tela Contas (lista ou calendário) e no cartão "Próximas
contas" do Mês, a pessoa paga, recebe e desfaz. Colar o código do boleto preenche valor e vencimento,
e um toque leva as contas para o calendário do aparelho, com aviso 1 dia antes. O ícone do app ganhou
atalhos, o app abre na hora e a importação de extrato sugere a categoria bem melhor.

### Adicionado
- Contas a pagar e a receber no banco (#301, ADR-0039): migration `V12` com as tabelas `conta` (descrição,
  valor previsto, categoria, primeiro vencimento e repetição: não repete, todo mês, todo ano ou parcelada
  de 2 a 120 vezes) e `conta_pagamento` (o vencimento pago e o lançamento que ele gerou). Os vencimentos
  não são gravados: saem da regra. Um vencimento é pago uma vez só; excluir a conta não apaga os
  lançamentos já gerados, e excluir o lançamento libera o vencimento.
- Cadastro de contas (#302): `GET/POST/PUT/DELETE /api/v1/contas`. O tipo (pagar ou receber) vem da
  categoria; parcelas só na parcelada (2 a 120); o primeiro vencimento fica entre 1 ano atrás e 2 anos à
  frente. Editar uma conta que se repete muda os próximos vencimentos; excluir mantém os lançamentos.
- Vencimentos do período (#302): `GET /api/v1/contas/vencimentos?de=&ate=` (até 2 anos) calcula os
  vencimentos de todas as contas, com a situação (`ATRASADA`, `EM_ABERTO` ou `PAGA`, com o lançamento
  gerado) e a parcela ("3 de 10"). As atrasadas de antes do período, até 1 ano atrás, também vêm. Dia 31
  cai no último dia dos meses curtos; 29/02 cai em 28/02 nos anos que não são bissextos.
- Pagar ou receber uma conta (#303): `POST /api/v1/contas/{id}/pagamentos` com o vencimento, o valor e a
  data (os dois podem ser diferentes do previsto) cria, numa transação só, o lançamento (com a categoria e a
  descrição da conta) e o pagamento, e devolve o lançamento. Ele aparece no Mês, na Busca, no PDF e na
  exportação como qualquer outro. Data que não é vencimento da conta dá `400`; vencimento já pago, `409`.
- Desfazer o pagamento (#303): `DELETE /api/v1/contas/{id}/pagamentos/{vencimento}` apaga o pagamento e o
  lançamento juntos, e o vencimento volta a ficar em aberto.
- Calendário das contas em `.ics` (#304, ADR-0040): `GET /api/v1/contas/calendario.ics` gera, na hora, um
  evento de dia inteiro por conta em aberto, a partir do próximo vencimento, com a repetição (as parceladas
  só com as parcelas que faltam; dia 31 cai no último dia dos meses curtos, como no app), os vencimentos já
  pagos adiantado de fora e um aviso 1 dia antes, às 9h. O `UID` é fixo por conta, para adicionar de novo
  atualizar em vez de duplicar. Opções: quais contas (`tipos=PAGAR,RECEBER`), valor no título
  (`valorNoTitulo`), categoria e parcelas na descrição (`detalhes`) e o nome do calendário (`nome`, até 60
  caracteres; padrão "Guardá — Contas"). Sem dependência nova.
- Tela Contas no app (#305): `/contas`, aberta pela Conta, com o que falta pagar e receber até o fim do
  mês, o filtro "Em aberto" e "Concluídas" e a lista agrupada em Atrasadas, Esta semana e Mais adiante
  (cada conta no próximo vencimento, com a repetição escrita: "Todo mês", "Parcela 3 de 10", "Todo ano").
  Nova conta e editar (`/contas/nova`, `/contas/:id`): a pagar ou a receber, descrição, valor, vencimento,
  categoria do tipo e repetição, com "em quantas vezes" e a data da última parcela na parcelada. Excluir
  pede confirmação e avisa que os lançamentos já gerados ficam. Sem internet, a tela avisa que as contas
  precisam de conexão. A demonstração tem contas de exemplo (uma de cada repetição e uma atrasada).
- Preencher a conta pelo código do boleto (#306): em Nova conta, colar (botão "Colar", onde o navegador
  deixa) ou digitar a linha digitável preenche o valor e o vencimento. Lê o boleto bancário (47 números, ou o
  código de barras de 44) e as contas de luz, água e tributos (48; só o valor, porque o vencimento não vem no
  código). Confere todos os dígitos verificadores e usa o fator de vencimento novo (de 22/02/2025) ou o antigo,
  o que der a data mais perto de hoje. Código errado mostra o motivo sem apagar o que foi digitado. Tudo no
  aparelho: o código não é salvo nem enviado, e não há dependência nova.
- Pagar ou receber uma conta no app (#307): tocar numa conta abre a folha "Pagar Internet" (ou "Receber
  Salário"), com o valor previsto e a data de hoje para ajustar, e o aviso de que vira um lançamento no Mês.
  Confirmar cria o lançamento e mostra "Pago: Internet." com "Desfazer". Nas Concluídas, cada pagamento mostra
  o valor e a data, o lançamento gerado e "Desfazer pagamento". "Editar conta" fica na folha. Na demonstração,
  pagar cria o lançamento no Mês de exemplo.
- Próximas contas no Mês (#308): no mês atual, um cartão com até 3 contas (as atrasadas primeiro, com ícone e
  texto: "Atrasada há 2 dias"), "Vence hoje", "Vence amanhã" e "Recebe em 3 dias · 10/12", o botão de pagar ou
  receber ali mesmo e "Ver todas". Nos outros meses, as contas daquele mês, pagas ou não. Pagar pelo cartão
  atualiza o saldo e a lista do Mês na hora. Sem contas, o cartão não aparece; sem internet, some sem erro; se
  só ele falhar, o resto do Mês continua. Respeita o olho de esconder os valores.
- Contas no calendário do app (#309): nas Contas, "Ver como" Lista ou Calendário. A grade do mês começa no
  domingo, com setas para os meses e as marcas de cada dia (a pagar: ponto; a receber: anel; atrasada: "!";
  paga ou recebida: ✓) e a legenda. Cada dia diz ao leitor de tela quantas contas tem, e as setas do teclado
  andam pelos dias. Tocar num dia mostra as contas dele, com pagar ou receber. O app lembra a última visão,
  no aparelho (e esquece ao sair, com as outras preferências).
- Adicionar as contas ao calendário do aparelho (#310, ADR-0040): nas Contas, "Adicionar ao calendário" abre a
  tela com as opções (quais contas, valor no título, categoria e parcela, nome do calendário) e a prévia de
  como fica. Um botão só leva todas as contas pelo melhor caminho do aparelho: no Android, compartilha o
  arquivo direto para o app de calendário; no iPhone, no iPad e no Safari do Mac, abre o arquivo e o
  calendário mostra "Adicionar todos"; no computador, baixa e diz como abrir. As opções ficam guardadas no
  aparelho. Sem internet, explica que precisa de conexão. A demonstração gera um `.ics` de exemplo.
- Atalhos no ícone do app instalado (#311): tocar e segurar o ícone mostra "Lançar despesa", "Lançar receita" e
  "Contas", com ícones próprios. O Lançar passa a aceitar `?tipo=despesa` ou `?tipo=receita` e abre já no tipo
  (também com o app aberto); sem o parâmetro, continua começando em Despesa.

### Corrigido
- O subtítulo das contas ("18/12 · Parcela 3 de 10") era cortado com reticências no celular estreito
  no app publicado (#312): no build, o estilo do Mês vinha depois do das Contas e ganhava. O subtítulo
  agora tem o estilo próprio e quebra a linha.
- O app abre na hora (#326): quem já entrou no aparelho não espera mais a conferência da sessão (até 8 s
  com o servidor acordando ou a rede lenta) olhando "Carregando…". O app abre com a pessoa guardada no
  aparelho e confere a sessão por trás; se ela venceu, leva ao login avisando. Trocar senha, editar o
  perfil e excluir a conta aparecem quando a conferência termina, sem o aviso de "Sem conexão" no meio.
- Teste da importação que às vezes falhava ao conferir o aviso de saída logo depois de salvar.

### Alterado
- A importação sugere a categoria melhor (#327, ADR-0038): além do histórico com a mesma descrição,
  reconhece a mesma loja com códigos, cidade ou "Pix enviado para" diferentes e, sem histórico, usa
  palavras comuns da descrição (Uber → Transporte, iFood → Alimentação fora, farmácia → Saúde, mercado →
  Mercado, Netflix → Assinaturas, salário → Salário). Só sem nada disso vem "Outras despesas" ou
  "Outras receitas".
- Uma categoria com contas também não pode ser excluída (#302): o `409` agora diz "A categoria tem
  lançamentos ou contas e não pode ser excluída."

### Segurança
- Revisão do M9 (#312): as tabelas `conta` e `conta_pagamento` têm RLS e a chave estrangeira composta
  impede um pagamento de apontar para a conta de outra pessoa; a API valida descrição, valor, parcelas,
  datas e o período dos vencimentos (até 2 anos); o `.ics` escapa o texto e tira os caracteres de
  controle, e o nome do calendário tem até 60 caracteres. O código do boleto é lido só no aparelho. Os
  testes de acessibilidade passaram a cobrir o cartão Próximas contas, o calendário do app e "Adicionar
  ao calendário"; no navegador, o axe não achou problemas nas telas do M9, nos dois temas, em 320 e
  1280 px.
- As tabelas novas têm RLS, como as outras (ADR-0034), e o pagamento só aponta para uma conta da mesma
  pessoa (chave estrangeira composta: a verificação de uma FK não passa pelo RLS).

## [0.10.0] - 2026-12-07

Seus dados (M8): a pessoa leva os dados para fora e traz o extrato do banco para dentro. Na Conta, o
grupo novo **Seus dados** exporta tudo num `.zip` com CSV (portabilidade da LGPD) e importa o extrato
do banco (OFX de qualquer banco, CSV do Nubank ou qualquer CSV com as colunas indicadas), sempre com
revisão antes de salvar e sem pedir a senha do banco. O Mês ganhou o PDF do mês. É o primeiro upload
do app: o arquivo é lido na memória e descartado, com limites de tamanho, de quantidade e de envios.

### Adicionado
- Exportar todos os seus dados (#268, ADR-0036): `GET /api/v1/eu/exportacao` devolve um `.zip` com
  `transacoes.csv`, `categorias.csv` e um `LEIAME.txt` que explica as colunas. Os CSV seguem o padrão
  brasileiro (abrem certo no Excel em português) e um texto que começa como fórmula ganha um `'` na
  frente, para a planilha não executar nada. O arquivo é criado na hora, não fica guardado no
  servidor e só traz os dados de quem está logado. Atende à portabilidade da LGPD.
- No app, a Conta ganhou o grupo **Seus dados**, com **Exportar meus dados** (#269): a tela mostra
  o que vem no arquivo e baixa o `.zip` num toque. Sem internet, explica que a exportação precisa
  de conexão e deixa tentar de novo. Na demonstração, baixa um `.zip` de exemplo.
- PDF do mês (#270, ADR-0037): `GET /api/v1/relatorios/mes?mes=AAAA-MM` devolve um PDF com o resumo
  (receitas, despesas e saldo), despesas e receitas por categoria (valor e %) e os lançamentos do mês,
  em tabelas que repetem o cabeçalho a cada página. Usa a fonte Manrope do app, embutida no arquivo.
  Mês fora do formato responde `400`. Só traz os dados de quem está logado.
- No app, o Mês ganhou o botão do PDF no cabeçalho (#271): baixa o PDF do mês aberto e avisa quando
  terminou. Sem internet, explica que o PDF precisa de conexão e oferece "Tentar de novo". Na
  demonstração, baixa um PDF de exemplo.

- Prévia da importação de extrato (#275, ADR-0038): `POST /api/v1/importacoes/previa` recebe o extrato
  (OFX, CSV do Nubank ou CSV com as colunas indicadas) e devolve os lançamentos com a categoria sugerida
  pelo histórico da pessoa e a situação de cada um: novo, "talvez já lançado" (mesma data, valor e tipo
  de um lançamento que já existe) ou já importado. **Nada é gravado** e o arquivo não fica guardado.
- Confirmar a importação (#276, ADR-0038): `POST /api/v1/importacoes` salva os lançamentos revisados
  numa transação só (um inválido não salva nenhum, e o erro diz qual) e ignora, sem erro, os que já
  tinham sido importados. Aceita datas de até 5 anos atrás, para trazer o histórico, e 1 ano à frente,
  para as parcelas da fatura do cartão.
- No app, **Importar extrato** (#277), na Conta (em Seus dados) e no Mês vazio: escolher o arquivo já
  manda para a prévia. Um arquivo vazio ou acima de 2 MB é recusado na hora, sem gastar um envio. Um
  CSV que o servidor não reconhece abre **Indicar as colunas**, com as primeiras linhas do arquivo e um
  palpite de qual coluna é a data, a descrição e o valor, e o sinal da despesa. Sem internet, explica
  que a importação precisa de conexão. Na demonstração, qualquer arquivo vira um extrato de exemplo.
- **Revisar e salvar** a importação (#278): a lista do extrato com filtros Todos, Novos e Revisar. Os
  novos já vêm marcados. Os possíveis duplicados vêm desmarcados e com o motivo escrito ("talvez já
  lançado", com o lançamento parecido, ou "já importado"). Tocar na categoria abre uma folha com as
  categorias do tipo, e a escolha pode valer para os outros lançamentos com a mesma descrição.
  "Salvar N lançamentos" leva à conclusão, com quantos foram salvos (e ignorados), as somas e "Ver no
  Mês". Sair da revisão sem salvar (outra tela, "Trocar o arquivo", fechar a aba) pede confirmação. Na
  demonstração, salvar cria os lançamentos e importar de novo mostra os mesmos como já importados.

### Segurança
- Revisão do upload no fim do M8 (#279): as mensagens de erro do extrato repetem no máximo 40
  caracteres do campo com problema, e a amostra de um CSV não reconhecido volta com até 30 colunas e
  60 caracteres por célula. Assim um arquivo malformado (por engano ou de propósito) não volta inteiro
  na resposta nem trava a tela de indicar as colunas.
- Primeiro upload do app (#275, ADR-0038): até 2 MB e 1.000 lançamentos, tipo conferido pelo conteúdo
  (um PDF renomeado para `.ofx` é recusado com `415`), até 10 prévias por pessoa a cada hora (`429`) e
  nada do arquivo em disco nem no log.

### Dependências
- OpenPDF 3.0.7 no backend, para gerar o PDF do mês (ADR-0037). Licença MPL 2.0 ou LGPL 2.1.

## [0.9.0] - 2026-11-25

Segurança antecipada (M7): a parte do bloco de segurança da Produção que não depende de servidor
foi adiantada, para que as funções novas dos próximos milestones já nasçam protegidas. O isolamento
entre usuários agora também vale dentro do banco (RLS), o app conecta com um usuário que não mexe na
estrutura das tabelas, e a API tem limites de uso por IP. O CodeQL (que já analisava o TypeScript) e
a varredura de segredos do GitHub foram conferidos. Para quem roda o projeto, o banco local precisa
ser recriado (ver a #248 abaixo). O app continua de desenvolvimento: a hospedagem é o M11.

### Segurança
- Limites de uso por IP (#250, ADR-0035): até 120 requisições por minuto em toda a API e até 3
  contas novas por hora. Acima disso, a resposta é `429` com o tempo de espera, e o app mostra a
  mensagem. Só conta o cadastro que deu certo: errar o formulário não gasta a cota. Os valores
  ficam em `guarda.limites.*` e podem ser ajustados sem mexer no código.
- Segunda camada de isolamento entre usuários, dentro do banco (#249, ADR-0034): RLS do PostgreSQL
  em `categoria`, `transacao` e `transacao_excluida`. Cada transação informa ao banco quem está
  logado, e o banco só mostra e só deixa gravar as linhas dessa pessoa. Mesmo que uma consulta nova
  esqueça o filtro por usuário, ela não vê os dados de outra pessoa. Categorias do sistema: todos
  leem, ninguém altera pelo app.
- O app conecta ao banco com um usuário que só lê e grava dados (#248, ADR-0034): o `guarda_app`.
  As migrations rodam com o dono das tabelas, um usuário separado. Assim, uma falha que permita
  rodar SQL pelo app não consegue criar, alterar nem apagar tabelas, e o RLS (próxima issue) vale de
  verdade. Em produção, o usuário das migrations vem de `SPRING_FLYWAY_USER` e
  `SPRING_FLYWAY_PASSWORD`. **Ambiente local:** o banco precisa ser recriado (`docker compose down -v`,
  que apaga os dados locais) e o `.env` ganha `GUARDA_APP_PASSWORD` (ver `docs/guias/rodar-o-projeto.md`).
- Um teste garante que toda tabela com `usuario_id` tem o RLS ligado (#253). Assim, uma tabela nova
  com dados de usuário não passa no CI se alguém esquecer as políticas.

### Alterado
- Dependências atualizadas pelo Dependabot: Spring Boot 4.2.0, springdoc 3.2.1, Maven 3.10.2,
  `@testing-library/jest-dom` 8 e outras sete atualizações menores no app.

### Corrigido
- O `backend/mvnw.cmd` voltou a ser guardado com fim de linha LF no repositório, como manda o
  `.gitattributes` (a atualização do Maven Wrapper o tinha gravado com CRLF, e o Git o mostrava
  como alterado em toda cópia local).

## [0.8.0] - 2026-11-23

Guardá (M6.5): antes da Produção, o projeto ganhou uma identidade própria. O app passa a se chamar
**Guardá**, inspirado no lobo-guará, que já era o mascote, com a paleta Guará (grafite, tons neutros
e o laranja do guará) e uma logo nova, o lobo "espiando a moeda". O nome novo vale no app, no
backend, no repositório e na demonstração. Não há usuários reais ainda, então nada foi migrado: o
tema escolhido, a fila offline e o banco local começam do zero. O app continua sendo de
desenvolvimento: a hospedagem na internet é o M7.

### Alterado
- Paleta Guará no app (#230, ADR-0033): grafite e tons neutros com o laranja do lobo-guará como
  destaque, nos dois temas, também na barra do sistema e na tela de abertura do app instalado. No
  tema escuro, o destaque passa a servir também como texto.
- Logo nova (#231, ADR-0033): o lobo-guará "espiando a moeda", no ícone do app, no favicon e nas
  telas.
- O app passa a se chamar **Guardá** (#232, ADR-0033): nas telas, no título da aba, no nome do
  app instalado e no "Sobre o Guardá" da Conta. No nome da logo, o "á" vem na cor de destaque.
  **Atenção:** as chaves guardadas no aparelho mudaram de nome, sem migração (ainda não há usuários
  reais). Ao atualizar, o tema escolhido e "esconder valores" voltam ao padrão, e lançamentos
  offline que ainda não foram enviados se perdem. Envie a fila antes de atualizar.
- Backend com o nome novo (#233, ADR-0033): pacote `io.github.igorpacheco1.guarda`, artefato
  `guarda`, classe `GuardaApplication`, configuração `guarda.login.*` e título "Guardá API" no
  OpenAPI. No ambiente local, o banco, o usuário, o container e o volume passam a se chamar
  `guarda`: **atualize o seu `.env`** (`POSTGRES_DB=guarda` e `POSTGRES_USER=guarda`). O banco
  local começa vazio num volume novo; o antigo (`easy-finance-postgres-data`) pode ser apagado com
  `docker volume rm easy-finance-postgres-data`.
- Repositório renomeado para `IgorPacheco1/Guarda` e documentação com o nome novo (#234). A
  demonstração agora fica em <https://igorpacheco1.github.io/Guarda/>; o endereço antigo
  (`/Easy-finance/`) deixou de funcionar, porque o GitHub Pages não redireciona.

## [0.7.0] - 2026-11-22

Redesenho (M6): as quatro abas ganharam uma versão nova, desenhada e aprovada em protótipos aba por
aba, para o app causar uma primeira impressão de produto antes da Produção. Categorias com cor e
ícone, Lançar mais rápido com o teclado do celular, um Mês que mostra para onde foi o dinheiro e uma
Conta que virou perfil. O app continua sendo de desenvolvimento: a hospedagem na internet é o M7.

### Adicionado
- Cor e ícone por categoria (#184, #185, #186, ADR-0031): 12 cores vibrantes (só nas categorias; a
  interface continua Capital Cacau) e uma lista fechada de ícones, guardadas na categoria (migration
  V7) e validadas no backend. A categoria aparece sempre com ícone e nome, nunca só pela cor.
- Lançar como calculadora (#187): o valor grande no topo, as 6 categorias mais usadas em grade
  ("Ver todas" para o resto), chips de data e descrição, o botão dizendo o que falta e uma
  confirmação com o saldo do mês antes e depois, "Lançar outra" e "Desfazer" (também offline).
- Mês novo (#188, #189, #190): olho para esconder os valores, números que contam ao abrir, uma frase
  comparando com o mês anterior, gráfico de gasto por dia com a média (endpoint
  `/api/v1/resumo/diario`), rosca por categoria e lançamentos agrupados por dia ("Hoje", "Ontem",
  "Segunda, 2 de novembro").
- Categorias redesenhadas (#191, #192): separadas entre "com gastos no mês" e "sem movimento", com o
  total e uma barra de comparação; tocar abre os lançamentos da categoria na Busca. Nova categoria e
  editar numa folha com prévia, ícones e cores.
- Conta como perfil (#193, #194, ADR-0032): nome no cadastro e avatar com iniciais e cor (sem foto),
  "Editar perfil", desde quando usa o app e os números da pessoa (dias seguidos lançando,
  lançamentos e categorias usadas). Trocar a senha em tela própria. Endpoints `/api/v1/eu/perfil` e
  `/api/v1/eu/estatisticas`; quem já tinha conta informa o nome no primeiro acesso.
- Preferências do aparelho (#195): tema Sistema, Claro ou Escuro e "esconder valores ao abrir",
  guardados só no aparelho e apagados ao sair.
- Movimento e telas vazias (#196): transição curta entre as telas e telas vazias com um convite,
  sempre respeitando o "reduzir movimento" do sistema.
- "Instalar o app" na Conta (#217): no Chrome e no Edge abre a janela de instalação do navegador; no
  iPhone, uma folha explica o caminho pelo botão Compartilhar; com o app já instalado, a opção some.

### Alterado
- Lançar com o teclado do celular (#216): o teclado desenhado na tela deu lugar ao teclado numérico
  do próprio celular, e o valor fica sempre à vista no topo. No iPhone, um toque no valor abre o
  teclado; a tecla de confirmar lança. No computador, o teclado físico continua funcionando.
- Layout da Conta (#217): perfil centralizado, números com ícone, listas com ícones (Preferências,
  Segurança e privacidade, Sobre) e o botão Sair na largura toda. "Seus dados e privacidade" virou
  uma tela própria, com "Excluir minha conta" no fim.
- README com cara de produto (#197): apresentação do app com imagens das telas e o botão da
  demonstração; a parte técnica foi para "Para desenvolvedores".
- Os testes de tela rodam no `StrictMode`, como o app (#223).

### Corrigido
- Folhas de nova categoria, editar categoria e editar perfil fechavam sozinhas ao abrir no
  desenvolvimento (#215).
- A aba "Conta" não ficava marcada em "Trocar senha" e "Seus dados e privacidade".
- Revisão de acessibilidade da release no navegador real (#198): o contorno de foco do teclado
  voltou no campo do valor, no botão de lançar ainda incompleto e no olho ligado do Mês; os itens das
  listas da Conta e o avatar passaram a ter o nome igual ao texto que aparece (WCAG 2.5.3).

## [0.6.0] - 2026-11-18

Acabamento (M5.5): o app ganhou a cara dele antes de ir para produção. Identidade visual com logo
definitiva, design system, todas as telas redesenhadas, layout para o computador, editar e excluir
lançamentos e um modo demonstração no GitHub Pages
(<https://igorpacheco1.github.io/Easy-finance/>). Por baixo: tipos do app conferidos contra a API
no CI, cobertura mínima de testes no backend e no app e testes de acessibilidade em todas as telas.
O app continua sendo de desenvolvimento: a hospedagem na internet é o M6.

### Adicionado
- Modo demonstração (#162, ADR-0030): o app inteiro só no navegador, com dados de exemplo e uma API
  falsa (MSW), publicado no GitHub Pages a cada merge na `main` e com link no README. Já abre logado,
  dá para lançar, ver o mês, buscar e gerenciar categorias, e uma faixa no topo avisa que é uma
  demonstração e que nada é salvo. O CI confere que o app normal não leva nada da demonstração.
- Layout para o computador (#161): a partir de 900px de largura, a navegação passa para uma coluna
  fixa à esquerda, com a logo, e o Mês mostra saldo e resumo à esquerda e a lista à direita. A
  Busca ganha uma coluna mais larga. No celular nada muda. Para quem usa teclado, o primeiro Tab
  mostra "Pular para o conteúdo".
- Editar e excluir um lançamento no app (#101): tocar num item da lista do Mês ou da Busca abre a
  tela "Editar lançamento", já preenchida, com os mesmos campos do lançamento. Excluir pede
  confirmação ("Não dá para desfazer") e o foco começa no "Cancelar". Depois de salvar ou excluir,
  o app volta para o mesmo mês ou a mesma busca, com um aviso. Editar e excluir precisam de
  internet (a fila do aparelho continua só para lançamentos novos, ADR-0019); um lançamento que já
  não existe mostra "não encontrado".
- Telas Entrar, Criar conta e Conta redesenhadas (#160): logo e título centralizados, formulário
  num cartão com o botão na largura toda, link "Criar conta" / "Entrar" com área de toque de 44px,
  e na Conta o e-mail em destaque e cada assunto num cartão, com "Excluir conta" afastado e com a
  borda vermelha.
- Telas Buscar e Categorias redesenhadas (#159): painel de filtros e listas de categorias em
  cartões com sombra, rótulos fortes, títulos das seções em maiúsculas pequenas, alternador
  Despesa/Receita igual ao do lançamento, botão de excluir contornado e erros com o ícone "!".
  Campos com 16px (sem o zoom do iPhone).
- Telas Lançar e Mês redesenhadas (#158) no design system: valor em destaque, títulos maiores,
  saldo e resumo por categoria em cartões com sombra, Despesas/Receitas do resumo como chips com
  visto, dias da lista em maiúsculas pequenas e lista sem caixa em volta (vale também para a busca).
  Campos de texto do lançamento com 16px (o iPhone não dá mais zoom ao tocar).
- Design system (#157, `docs/design-system.md`): o app passa para a paleta Capital Cacau e a fonte
  Manrope (servida pelo próprio app, também offline), com variáveis para cores, texto, espaço,
  raios, sombra e movimento. Acessibilidade: bordas de campos e botões com contraste de 3:1 ou
  mais, chip selecionado com um visto, erro de campo com ícone, foco do teclado mais visível,
  nenhum texto abaixo de 13px e respeito ao "reduzir movimento" do sistema. A barra do resumo
  deixou de usar `style` inline (pronta para CSP estrita).
- Logo definitiva (#156, ADR-0029): a silhueta de uma carteira em cacau sobre o caramelo da
  marca, nos ícones do app (Android, iPhone e aba do navegador), nas telas de entrar e criar conta
  e no README. Cores da barra do sistema e da tela de abertura na paleta Capital Cacau.

### Alterado
- Tipos do app conferidos no CI (ADR-0028, #151): um teste do backend grava a especificação
  OpenAPI em `backend/target/openapi.json`, o `npm run api:tipos` gera os tipos a partir dela (sem
  precisar do backend rodando) e o CI falha se o `web/src/api/esquema.d.ts` versionado estiver
  diferente.
- Tela do mês: o saldo carrega separado da lista de lançamentos, como o resumo por categoria. Se
  só o saldo falhar, a lista continua na tela, e o "Tentar de novo" do cartão pede só o saldo; se
  só a lista falhar, o saldo continua aparecendo (#153).
- Acessibilidade verificada nos testes (#154): o axe-core roda em cada tela do app e o CI falha
  com qualquer violação; checklist manual (teclado, zoom, leitor de tela) no `CONTRIBUTING.md`.
- Cobertura dos testes do app medida e exigida (#152): `npm run test:cobertura` mede todos os
  arquivos de `web/src/` (menos `main.tsx` e o service worker) e falha abaixo de 95% das linhas ou
  85% dos branches; no CI, resumo na aba Summary e relatório HTML para baixar.
- Cobertura mínima do backend (#168; a #69, que pedia isso, já estava fechada): o `./mvnw verify`
  (e o CI) falha se a cobertura cair abaixo de 95% das linhas ou 85% dos branches. Hoje: 98,4% e
  91,1%.

### Corrigido
- Navegando pelo teclado no celular, o item focado podia ficar escondido atrás da barra de
  navegação ou do botão "Lançar": agora a tela rola deixando esse espaço livre (WCAG 2.4.11,
  revisão da v0.6.0, #163).
- Ao rolar a tela de lançamento, uma tira do conteúdo aparecia entre o botão "Lançar" e a barra de
  navegação (#163).
- Na demonstração, a faixa do topo passou a ser uma região da página (`<aside>`), que o leitor de
  tela lista com as outras (achado do axe, #163).
- A barra de navegação do celular tinha espaço para 3 destinos e mostrava 4 ("Conta" caía
  para uma segunda linha): agora as colunas se ajustam à quantidade de destinos (#161).
- Telas de entrar e criar conta sem região principal (`<main>`): o leitor de tela não tinha
  como pular direto para o conteúdo (#154, achado do axe).
- Fim de linha do `backend/mvnw.cmd` normalizado no Git (o Dependabot o gravou com CRLF no #147, e o
  arquivo aparecia sempre como modificado).
- OpenAPI de `GET /api/v1/auth/csrf`: não anuncia mais um parâmetro `token` obrigatório que não
  existe (o token vem da sessão). Os tipos do app deixam de pedir esse parâmetro (#151).

## [0.5.0] - 2026-11-15

Segurança e multiusuário (M5): cada pessoa cria a própria conta, entra e vê só os próprios dados.
O app ganhou as telas de entrar, criar conta e "Conta", e a API passou a exigir login em tudo. O app
ainda é de desenvolvimento: a hospedagem na internet (HTTPS, backups, limite de requisições) é o M6.
**Atenção ao atualizar:** a migration V4 apaga as transações e categorias personalizadas sem dono
do banco local; o app exige criar uma conta na primeira vez.

### Adicionado
- Usuário e dono dos dados (M5, #123): tabela `usuario` e `usuario_id` em transações, ids de
  transações excluídas e categorias personalizadas (migration V4). Apagar o usuário apaga os dados
  dele. **A V4 apaga os dados de teste sem dono do banco local** (ficam as categorias do sistema).
  Até a issue de login, a API usou um usuário provisório fixo (ADR-0021), já removido (#125).
- Cadastro de usuário: `POST /api/v1/auth/cadastro` com e-mail e senha (8 caracteres a 72 bytes,
  sem exigir símbolo). O e-mail vale sem diferenciar maiúsculas e é único (`409` se repetido); a
  senha é guardada só como hash BCrypt, custo 12, e nunca é devolvida (#124, ADR-0020). Ainda não
  deixa a pessoa logada (a partir da #125 deixa).
- Entrar, sair e manter a sessão (M5, #125, ADR-0020): `GET /api/v1/auth/csrf`,
  `POST /api/v1/auth/entrar`, `POST /api/v1/auth/sair` e `GET /api/v1/eu`. Sessão no servidor
  (Spring Session JDBC, tabelas na migration V5), cookie `HttpOnly`, `Secure` (menos no perfil `dev`)
  e `SameSite=Strict`, 30 dias sem uso. Proteção CSRF: o token vem em `GET /auth/csrf` e volta no
  cabeçalho `X-XSRF-TOKEN` em todo `POST`, `PUT` e `DELETE`. O cadastro já deixa a pessoa logada.
  E-mail inexistente e senha errada dão a mesma resposta (`401`), com o mesmo tempo. Novas
  dependências do backend: `spring-boot-starter-security`, `spring-boot-starter-session-jdbc` e,
  nos testes, `spring-boot-starter-security-test`.
- Limite de tentativas de login (M5, #126, ADR-0022): 5 falhas por e-mail e 20 por IP em 15 minutos
  (ajustável em `easyfinance.login.*`) bloqueiam o login com `429` e `Retry-After`, até com a senha
  certa. E-mail sem conta recebe a mesma resposta. A contagem fica no banco (migration V6), só com
  hash do e-mail e do IP. Login certo zera as falhas do e-mail. Sem dependência nova.
- Trocar a senha e excluir a conta (M5, #127, ADR-0024): `PUT /api/v1/eu/senha` e
  `DELETE /api/v1/eu`, ambos pedindo a senha atual. Senha errada dá `400` (não `401`, para o app não
  achar que a sessão caiu) e conta no mesmo limite de tentativas do login (`429`). Trocar a senha
  encerra as outras sessões da conta e mantém a atual; excluir apaga o usuário com tudo dele
  (transações, categorias, sessões) e encerra a sessão. **Só backend:** a tela "Minha conta" vem
  depois da tela de login. Sem dependência nova.
- Categorias por usuário (M5, #128, ADR-0025): cada pessoa vê as categorias do sistema e as dela; a
  de outra pessoa responde `404` na busca, na edição e na exclusão, como se não existisse. A
  listagem `?ordem=USO` conta só as transações da própria pessoa. O nome precisa ser único entre as
  categorias do sistema e as da pessoa (`409`); duas pessoas podem ter categorias com o mesmo nome.
  Editar ou excluir categoria do sistema continua `409`. Sem migration nem dependência nova.
- Transações por usuário (M5, #129, ADR-0026): cada pessoa vê e altera só as próprias transações; a
  de outra pessoa responde `404` (busca, edição e exclusão). Listagem, saldo e resumo por categoria
  contam só as dela. Lançar numa categoria de outra pessoa (ou filtrar por ela) dá `400`, como uma
  categoria que não existe. O `410` vale só para ids que a própria pessoa excluiu. Enviar um `id` que
  já é de transação de outra pessoa dá `409`, sem dizer de quem é. Sem migration nem dependência nova.
- Entrar, criar conta e sair no app (M5, #130, ADR-0027): telas `/entrar` e `/criar-conta`, rotas
  protegidas e a tela "Conta" (sair, trocar a senha e excluir a conta, com confirmação pela senha).
  Uma sessão vencida no meio do uso leva ao login com aviso. Sem conexão, o app abre como o último
  usuário do aparelho e deixa lançar offline. Cada lançamento da fila tem dono e só sai na sessão
  dele; sair, excluir a conta ou entrar com outra conta apaga os dados do aparelho (com aviso se
  havia lançamentos não enviados). Banco do aparelho na versão 2. Sem dependência nova.
- Prova de isolamento com duas sessões reais (M5, #131): Ana e Bia se cadastram pela API, cada uma
  com o próprio cookie e token CSRF, e os testes tentam ler, alterar e excluir os dados uma da
  outra em todos os endpoints, nos dois sentidos. Só testes.
- Revisão de segurança do M5 (#132): teste de que as respostas 401, 403 e 429 também proíbem cache
  (`no-store`) e a troca de tipo (`nosniff`). A revisão não achou vazamento entre contas; os
  limites aceitos ficam registrados no [roadmap](docs/roadmap.md#próximo-m6) para o M6.

### Alterado
- **Licença trocada de MIT para PolyForm Noncommercial 1.0.0** (#139, ADR-0023): o código continua
  visível, mas o uso comercial exige permissão do autor. Versões até a v0.4.0 continuam sob a MIT
  para quem já as recebeu. Atualizados `LICENSE`, o selo e a seção do README, `<licenses>` do
  `pom.xml` e `license` do `web/package.json`.
- **A API agora é fechada por padrão** (#125): tudo exige login, exceto `/actuator/health`, a
  documentação (só no perfil `dev`) e os endpoints de cadastro, entrar, sair e CSRF. Sem login, `401`
  (`ProblemDetail`); token CSRF ausente ou inválido, `403`. **O app web ganhou a tela de login na #130.**
- O usuário provisório (ADR-0021) foi removido: o dono dos dados passou a ser o usuário da sessão.

## [0.4.0] - 2026-11-09

Consultas e offline (M4): encontrar e entender os lançamentos e lançar mesmo sem internet. Busca
com filtros e rolagem infinita, resumo por categoria na tela do mês, categorias mais usadas
primeiro e lançamento offline com envio automático, inclusive em segundo plano no Android e no
computador. Ainda sem login: use só na rede de casa, com dados de teste, até o M5.

### Adicionado
- Lançar sem internet: sem conexão (ou sem resposta em 10 segundos), o lançamento fica guardado
  no aparelho (IndexedDB) e é enviado depois, com o mesmo id. No Chrome e no Edge, o envio
  acontece quando a conexão volta, mesmo com o app fechado (Background Sync); no iPhone, ao abrir
  o app ou quando a conexão volta com ele aberto. Aviso de lançamentos aguardando envio nas telas
  Lançar e Mês, com "Enviar agora"; lançamento excluído em outro aparelho pergunta se descarta ou
  lança de novo. As categorias ficam guardadas para lançar offline (#100, ADR-0019). Novas
  dependências do app: `idb` (e, em desenvolvimento, `fake-indexeddb`, `workbox-precaching` e
  `workbox-routing`).
- Reenvio de uma transação já excluída não a recria mais: o id excluído fica guardado (tabela
  `transacao_excluida`, migration V3, só id e data) e o `POST /api/v1/transacoes` com esse id
  responde `410 Gone` (#98). Prepara o lançamento offline.
- Categorias mais usadas primeiro na tela Lançar: `GET /api/v1/categorias?ordem=USO` ordena
  pela quantidade de lançamentos dos últimos 90 dias (empate e sem uso: ordem alfabética). Sem
  o parâmetro, a ordem continua alfabética (#97).
- Resumo por categoria na tela do Mês: cada categoria com o valor, o percentual escrito e uma
  barra proporcional, com a troca entre despesas e receitas. Se só o resumo falhar, o resto da
  tela continua funcionando (#96).
- Resumo por categoria na API: `GET /api/v1/resumo?de=...&ate=...` devolve, separado em
  receitas e despesas, o total, a quantidade de lançamentos e o percentual de cada categoria
  sobre o total do seu tipo, da maior para a menor (#95).
- Tela de busca no app (lupa no cabeçalho da tela do Mês): busca pelo texto da descrição
  enquanto se digita, filtros de tipo, categoria, faixa de valor e período, resultados de
  qualquer época com rolagem infinita, e a busca guardada no endereço da página (#94).
- Filtros na listagem de transações: `categoriaId`, `tipo`, `descricao` (texto contido, sem
  diferenciar maiúsculas) e `valorMinimo`/`valorMaximo` (pontas incluídas), combináveis entre si,
  com o período e com a paginação (#93, ADR-0018).
- Tela do Mês com rolagem infinita: as transações chegam em partes e a próxima é carregada ao
  chegar ao fim da lista, com o botão "Carregar mais" para quem navega pelo teclado (#92).

### Alterado
- READMEs reorganizados: o principal mostra o app (imagens), as funcionalidades, os destaques
  técnicos e a arquitetura; o passo a passo de rodar foi para `docs/guias/rodar-o-projeto.md`; o
  `backend/` ganhou README próprio (#115).
- O service worker do PWA passou a ser escrito no projeto (`web/src/sw.ts`, modo
  `injectManifest`), para o envio em segundo plano; o cache continua só com a casca do app.
- Na lista de lançamentos, dias de outro ano mostram o ano junto ("Sábado, 20/12/2025").
- Dependências do app atualizadas pelo Dependabot: `lucide-react` 1.70.0, `msw` 3.0.4,
  `oxlint` 1.92.0 e `vite` 8.3.6 (#116).
- **API (incompatível):** `GET /api/v1/transacoes` passou a ser paginado. Aceita `pagina`
  (começa em 1) e `tamanho` (de 1 a 100; padrão 20) e devolve
  `{ itens, pagina, tamanho, temMais }` em vez de uma lista. A ordem ganhou o `id` como
  desempate final, para nenhuma transação aparecer em duas páginas (#92, ADR-0017).

### Segurança
- No perfil `dev`, o backend só aceita conexões do próprio computador (`server.address:
  127.0.0.1`). O celular continua funcionando pelo proxy do Vite, que agora aponta para
  `127.0.0.1:8080`. O guia do celular avisa para usar o modo de rede só em casa e com dados de
  teste, já que ainda não há login.
- Respostas da API com `Cache-Control: no-store` e `X-Content-Type-Options: nosniff`, para dados
  financeiros não ficarem em cache no navegador ou na rede.
- O log da violação de integridade não grava mais a mensagem do banco (que trazia a linha
  recusada, com valor e descrição): só o nome da restrição.
- A busca pela descrição aceita no máximo 255 caracteres (400 acima disso).

## [0.3.0] - 2026-11-05

PWA mínimo (M3): a primeira interface usável. App instalável no celular e no computador para
lançar receitas e despesas em poucos toques, ver o mês com o saldo e gerenciar as categorias,
rodando localmente. Ainda sem login: use só na rede de casa, com dados de teste, até o M5.

### Adicionado
- Projeto do front-end em `web/` (PWA): React 19, TypeScript 7 em modo estrito e Vite 8, com
  oxlint e Prettier (ADR-0011), Vitest e Node 26 fixado (`.nvmrc`). Dependabot para npm.
- Layout base do app, pensado para o celular: navegação inferior com Lançar, Mês e Categorias,
  tema claro e escuro seguindo o sistema (paleta Champagne) e página de endereço inexistente
  (ADR-0012).
- Cliente HTTP do app para a API (`web/src/api/`): funções por recurso, erros da API
  (ProblemDetail) prontos para a tela, tipos gerados do OpenAPI, proxy do Vite para o backend no
  desenvolvimento e testes com MSW (ADR-0013).
- Tela de lançamento rápido: valor no estilo caixa registradora, categoria e data com um toque,
  validação igual à da API, aviso com "Desfazer" e reenvio seguro com o id gerado no aparelho
  (ADR-0014).
- Tela do mês: saldo em destaque (receitas, despesas e saldo), transações agrupadas por dia
  ("Hoje", "Ontem", dia da semana), setas para o mês anterior e o próximo (o mês fica no
  endereço, `/mes?m=AAAA-MM`) e estados de carregando, vazio e erro.
- Tela de categorias: despesas e receitas em ordem alfabética, categorias do sistema marcadas
  como "Padrão"; criar, renomear e excluir categorias personalizadas na própria tela, com
  confirmação e a explicação da API quando a categoria está em uso.
- Guia para abrir o app no celular com HTTPS na rede de casa (`docs/guias/celular-com-https.md`),
  testado no iPhone, e o comando `npm run dev:celular`. O HTTPS do servidor de desenvolvimento
  liga só quando o certificado é informado no `web/.env.local`.
- App instalável (PWA) no celular e no computador: nome, ícone e cores próprios, abre sem a
  barra do navegador e também sem internet (só a casca do app fica guardada; nenhum dado
  financeiro vai para o cache), aviso "Nova versão do app disponível" com o botão "Atualizar" e
  guia [Instalar o app](docs/guias/instalar-o-app.md) com as limitações do iPhone (ADR-0015).
- Testes de tela do app com Testing Library e jsdom (ADR-0016): lançamento, mês, categorias,
  navegação e avisos, com a API falsa do MSW; rodam no CI a cada PR.
- Guia [Preparar o computador](docs/guias/preparar-o-computador.md) para a primeira vez, e no
  README a ordem para rodar tudo (banco, backend, app), as portas e os endereços, o acesso pelo
  celular com as limitações de HTTPS e a solução dos problemas mais comuns.

### Alterado
- Documentação da API (OpenAPI): os campos que sempre vêm nas respostas de categorias,
  transações, saldo e erros de campo passaram a ser marcados como obrigatórios; os tipos do app
  são gerados já corretos, sem ajuste à mão.

### Segurança
- Alertas moderados do `npm audit` nas ferramentas de build do PWA (`glob` e `minimatch`)
  corrigidos com um `overrides` no `web/package.json`. Fica um alerta baixo sem correção
  disponível (`deepmerge`), só no build (ADR-0015).

## [0.2.0] - 2026-11-03

Núcleo da API (M2): categorias, transações e saldo por período, com validação, erros
padronizados em português, criação idempotente e documentação OpenAPI. Ainda sem login: a API
deve rodar só localmente até o M5.

### Adicionado
- API de categorias em `/api/v1/categorias`: criar, listar (com filtro opcional `?tipo=`),
  buscar por id, renomear e excluir. Nome único sem diferenciar maiúsculas; categorias do
  sistema e categorias com transações não podem ser alteradas nem excluídas.
- API de transações em `/api/v1/transacoes`: criar, listar (da mais recente para a mais antiga),
  buscar por id, editar e excluir. Cada transação traz a categoria resumida (id, nome e tipo);
  categoria inexistente é recusada como erro no campo `categoriaId`.
- Documentação da API em OpenAPI com springdoc (ADR-0010): especificação em `/v3/api-docs`
  (JSON) e `/v3/api-docs.yaml`, e Swagger UI em `/swagger-ui.html`, disponíveis só no perfil `dev`.
  Endpoints com descrições, exemplos e o formato das respostas de erro.
- Listagem de transações por período (`GET /api/v1/transacoes?de=...&ate=...`, dias das pontas
  incluídos) e saldo do período (`GET /api/v1/saldo?de=...&ate=...`) com receitas, despesas e
  saldo calculados no banco, em decimal exato.
- Criação idempotente de transações: o cliente pode enviar o próprio `id` no `POST`. Reenviar
  o mesmo `id` com os mesmos dados devolve a transação existente (`200`), sem duplicar; com
  dados diferentes, `409 Conflict`. Prepara o lançamento offline do PWA (M4).
- Validação das transações: valor maior que zero com no máximo 2 casas decimais, descrição com
  até 255 caracteres e data entre 1 ano antes e 1 ano depois de hoje (na edição, a data só é
  conferida se mudar, para lançamentos antigos continuarem editáveis).
- Erros da API no formato ProblemDetail (RFC 9457, `application/problem+json`), com título e
  mensagem em português. Erros de validação listam cada campo inválido (`erros`); JSON mal
  formado, valor fora das opções e id inválido dizem o que está errado; erros inesperados
  respondem 500 sem expor detalhes internos.
- Testes em três camadas: unidade dos services (Mockito), controllers (`@WebMvcTest`) e
  ponta a ponta com PostgreSQL real (Testcontainers), descritas em `docs/architecture/overview.md`.

### Alterado
- Versão do JaCoCo atualizada para 0.8.16.

## [0.1.0] - 2026-10-28

Primeira versão: fundação do repositório (M0) e esqueleto do backend (M1). Ainda sem API de
negócio: a aplicação sobe, conecta no PostgreSQL, aplica o schema e expõe o health check.

### Adicionado
- Estrutura profissional do repositório (M0): README realista, LICENSE, CONTRIBUTING,
  SECURITY, templates de issue e PR, CODEOWNERS, `.editorconfig` e `.gitattributes`.
- CI com GitHub Actions (build do backend e do front-end quando existirem, e validação do título do PR).
- Dependabot para GitHub Actions.
- ADRs iniciais (`docs/adr`), incluindo a decisão de interface como PWA (React + TypeScript), visão de arquitetura e roadmap por milestones.
- `CLAUDE.md` com o acordo de trabalho com assistentes de IA (rastreabilidade e consulta prévia).
- Scripts de configuração do GitHub (`tools/github-bootstrap`): labels, milestones,
  issues, project board e ruleset da `main`.
- Modelo de domínio com diagrama ER (`docs/architecture/domain-model.md`), schema em DBML
  para o dbdiagram.io (`docs/architecture/schema.dbml`) e ADRs de
  identificador UUID, representação de dinheiro e categorias com tipo (sistema + personalizadas).
- Projeto Spring Boot do backend em `backend/` (Java 21, Maven Wrapper), com Web, Validation,
  Data JPA, PostgreSQL, Flyway, Actuator, Testcontainers e Lombok (regras no ADR-0009).
- Ambiente local com PostgreSQL 18 via Docker Compose (`compose.yaml`), com volume nomeado,
  healthcheck e credenciais no `.env` (modelo em `.env.example`).
- Perfis de configuração `dev` e `test`, com credenciais só por variável de ambiente
  (o perfil `dev` reaproveita o `.env` do Compose) e padrões seguros na configuração base.
- Health check em `/actuator/health`, sem detalhes internos fora do perfil `dev`; demais
  endpoints do Actuator ficam fechados.
- Schema inicial do banco por migrations Flyway: tabelas `categoria` e `transacao` com chaves,
  restrições (`CHECK`, `FOREIGN KEY`) e índices (V1), e as 19 categorias padrão do sistema (V2).
- Relatório de cobertura de testes com JaCoCo, gerado no `verify` e publicado no CI.
- Dependabot para as dependências Maven do backend.

### Alterado
- Protótipo em console com SQLite movido para `legacy/prototype-sqlite` (congelado).
- Actions do CI atualizadas para as versões com Node 24 (`checkout` 7, `setup-java` 6,
  `upload-artifact` 7, `setup-node` 7, `action-semantic-pull-request` 6) e JaCoCo 0.8.15.

### Removido
- Arquivos de IDE (`.idea/`) e banco de dados local (`data/*.db`) removidos do versionamento.

[Não lançado]: https://github.com/IgorPacheco1/Guarda/compare/v1.1.0...HEAD
[1.1.0]: https://github.com/IgorPacheco1/Guarda/compare/v1.0.0...v1.1.0
[1.0.0]: https://github.com/IgorPacheco1/Guarda/compare/v0.12.0...v1.0.0
[0.12.0]: https://github.com/IgorPacheco1/Guarda/compare/v0.11.0...v0.12.0
[0.11.0]: https://github.com/IgorPacheco1/Guarda/compare/v0.10.0...v0.11.0
[0.10.0]: https://github.com/IgorPacheco1/Guarda/compare/v0.9.0...v0.10.0
[0.9.0]: https://github.com/IgorPacheco1/Guarda/compare/v0.8.0...v0.9.0
[0.8.0]: https://github.com/IgorPacheco1/Guarda/compare/v0.7.0...v0.8.0
[0.7.0]: https://github.com/IgorPacheco1/Guarda/compare/v0.6.0...v0.7.0
[0.6.0]: https://github.com/IgorPacheco1/Guarda/compare/v0.5.0...v0.6.0
[0.5.0]: https://github.com/IgorPacheco1/Guarda/compare/v0.4.0...v0.5.0
[0.4.0]: https://github.com/IgorPacheco1/Guarda/compare/v0.3.0...v0.4.0
[0.3.0]: https://github.com/IgorPacheco1/Guarda/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/IgorPacheco1/Guarda/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/IgorPacheco1/Guarda/releases/tag/v0.1.0
