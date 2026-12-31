# ADR-0038: Importação de extratos (OFX e CSV) com revisão antes de salvar

- **Status:** Aceita
- **Data:** 2026-11-27

## Contexto

Lançar à mão o mês inteiro cansa. A pessoa pode baixar o extrato no app ou no site do banco e trazer
para o Guardá, **sem dar a senha do banco** e sem Open Finance (descartado por custo e regulação). É
também o **primeiro upload do app**, então a entrada do arquivo é um ponto novo de ataque. O
planejamento do M8 (#266) decidiu o desenho com o autor; a implementação vai da #272 à #278.

## Decisão

### Formatos

1. **OFX**, o formato que a maioria dos bancos oferece, nas versões 1.0.2 (SGML, tags sem fechamento,
   comum nos bancos brasileiros) e 2.x (XML).
2. **CSV do Nubank** (conta e fatura do cartão), reconhecido pelo cabeçalho. Outros bancos entram
   depois, um layout por vez.
3. **Qualquer outro CSV**, com a pessoa indicando a coluna da data, da descrição e do valor, o formato
   da data e o sinal das despesas.

### Leitores próprios, sem dependência nova

4. **O OFX é lido por um leitor nosso, pequeno**, que só procura os blocos `STMTTRN` (`TRNTYPE`,
   `DTPOSTED`, `TRNAMT`, `FITID`, `MEMO`/`NAME`). Ele lê o arquivo **como texto**, sem parser XML,
   então não existe risco de XXE (entidades externas do XML). Trata o encoding do cabeçalho
   (`CHARSET:1252` ou UTF-8) e datas como `20261127000000[-3:BRT]`.
5. **O CSV também é lido por código nosso:** separador `,` ou `;`, aspas, UTF-8 (com ou sem BOM) ou
   Windows-1252, vírgula ou ponto decimal.
6. Os testes usam **arquivos de exemplo inventados**. Extratos reais nunca entram no repositório.

### Duas etapas, sem estado no servidor

7. **Prévia** (`POST /api/v1/importacoes/previa`, multipart): o arquivo é lido, conferido e
   descartado. A resposta traz cada lançamento com a categoria sugerida e a situação: `NOVO`,
   `TALVEZ_JA_LANCADO` (com o lançamento parecido) ou `JA_IMPORTADO`. **Nada é gravado.**
8. **Confirmação** (`POST /api/v1/importacoes`): o app manda a lista revisada (até 1.000 itens), cada
   item é validado como um lançamento comum, e **tudo é salvo numa transação só**. Um item inválido
   não salva nenhum.
9. **Sem tabela de rascunho:** a revisão fica no app entre as duas chamadas. Não há rascunho para
   limpar, nem tabela nova para proteger com RLS.

### Limites do upload

10. **Até 2 MB por arquivo** (`spring.servlet.multipart.*`, `413`) e **até 1.000 lançamentos** por
    importação. Um ano de extrato em OFX tem cerca de 200 KB.
11. **O tipo é conferido pelo conteúdo**, não pelo `Content-Type` nem pela extensão, que o navegador e
    a pessoa podem mandar errado: OFX começa com `OFXHEADER:` ou `<?xml` e traz `<OFX>`; CSV tem de
    ser texto, sem bytes nulos. Fora disso, `415`.
12. **Cerca de 10 prévias por hora por pessoa**, no pacote `limites/` (ADR-0035), com `429` e
    `Retry-After`: cada prévia lê um arquivo inteiro e custa mais que uma requisição comum.
13. **Nada em disco e nada do conteúdo no log.** Os erros saem em ProblemDetail, em português, com o
    número da linha ou do lançamento com problema.

### Duplicados

14. **Coluna nova `id_externo` na `transacao`** (opcional), com índice único parcial em
    `(usuario_id, id_externo)`. A `transacao` já tem RLS (ADR-0034).
15. O valor é um **hash SHA-256** de origem + banco + conta + `FITID` (OFX) ou do identificador da
    linha (CSV da conta do Nubank). Assim **o número da conta no banco nunca é gravado**, e a mesma
    linha importada de novo é reconhecida (`JA_IMPORTADO`). Na confirmação, um `id_externo` que já
    existe é ignorado e contado, sem erro.
16. Sem identificador (fatura do cartão, CSV genérico) e para os lançamentos feitos à mão: **"talvez
    já lançado"** quando a data e o valor batem com um lançamento que já existe.
17. Na revisão, os duplicados chegam **desmarcados e com o motivo escrito**, e a pessoa decide.

### Categoria sugerida

18. **Pelo histórico da própria pessoa:** a última categoria usada com a mesma descrição (normalizada:
    sem acentos, maiúsculas e números variáveis). Sem histórico, a categoria padrão do tipo, que vem do
    sinal do valor. Na revisão, trocar a categoria pode valer para todos do extrato com a mesma
    descrição.

## Alternativas consideradas

- **ofx4j (biblioteca):** lê SGML e XML, mas quase não tem manutenção e traz o cliente e o servidor
  OFX inteiros, de que não precisamos.
- **Ler o arquivo no próprio app** e mandar só as linhas em JSON: sem upload, mas a leitura do extrato
  ficaria no front-end (contra as camadas do projeto) e sem a validação no backend.
- **Rascunho da importação no banco:** a revisão sobreviveria a fechar o app, mas exigiria uma tabela
  nova com RLS e a limpeza dos rascunhos abandonados.
- **Tabela própria para os ids externos:** mais uma tabela com RLS para guardar uma informação só.
- **`id` da transação derivado do `FITID` (UUID v5):** sem mudar o schema, mas esconde o significado
  dentro do `id` e mistura duas ideias numa coluna.
- **Categoria por regras fixas** ("iFood" vira Alimentação): envelhece rápido e não serve para as
  categorias de cada pessoa.

## Consequências

- Positivas: importar sem senha do banco e sem dependência nova; nada é salvo sem revisão; a mesma
  linha não entra duas vezes; o número da conta não fica guardado.
- Negativas / custos assumidos:
  - Cada banco escreve o OFX de um jeito: o leitor vai precisar de ajustes quando aparecer um arquivo
    diferente. Os testes com amostras ajudam a não quebrar o que já funciona.
  - Fechar o app no meio da revisão perde a revisão (é só escolher o arquivo de novo).
  - "Talvez já lançado" por data e valor pode marcar dois gastos iguais e legítimos no mesmo dia. A
    pessoa decide na revisão.
  - Um lançamento importado e depois excluído volta se o mesmo extrato for importado de novo (o
    `id_externo` some com ele). Aceito por enquanto: a revisão mostra o lançamento como novo.
  - A importação precisa de internet.

## Atualização (2026-12-08, #327)

Na prática, a primeira importação vinha quase toda em "Outras despesas": os extratos (OFX e CSV do
Nubank) não trazem a categoria do banco, e o histórico só achava a descrição igual. A sugestão (item
18) passa a seguir esta ordem, sempre entre as categorias que a pessoa enxerga e do mesmo tipo:

1. **Histórico exato:** a última categoria usada com a mesma descrição normalizada (como antes).
2. **Histórico tolerante:** a última usada com a mesma loja, mesmo com códigos, cidade ou "Pix enviado
   para" diferentes. A chave tira as palavras que o banco põe em volta, as palavras de 1 e 2 letras e
   fica com as 2 primeiras que sobram (`Textos.chaveTolerante`).
3. **Palavras-chave:** uma lista no código (`PalavrasChave`) liga palavras comuns às categorias do
   sistema ("uber" → Transporte, "ifood" → Alimentação fora, "farmacia" → Saúde, "netflix" →
   Assinaturas). Só palavra inteira, a expressão mais longa ganha ("uber eats" → Alimentação fora) e
   algumas expressões não indicam nada ("mercado livre", "mercado pago").
4. **Padrão do tipo:** "Outras despesas" ou "Outras receitas".

- **Por que agora aceitar regras fixas** (a alternativa descartada acima): elas entram só depois do
  histórico, então nunca passam por cima do que a pessoa já escolheu, e só apontam para categorias do
  sistema, que existem para todos. O custo de envelhecer é pequeno: uma palavra errada só muda a
  sugestão, e a pessoa revisa antes de salvar.
- **Por que a lista fica no código e não no banco:** mudar uma palavra muda o comportamento para
  todos; assim passa por revisão e testes, sem migration. Um teste confere que toda categoria citada
  existe no sistema.
- **Custo aceito do histórico tolerante:** duas lojas diferentes com as mesmas 2 primeiras palavras
  ("Maria Souza Lima" e "Maria Souza Pereira") se confundem. O histórico exato ainda ganha, e a
  revisão mostra a sugestão.

## Atualização (2026-12-31, #410)

Com o cartão de crédito (ADR-0045), a fatura deixa de entrar como lançamentos soltos:

- **A pessoa diz antes de onde é o arquivo:** da conta ou de um cartão e, nele, o mês da fatura (`cartaoId` e
  `fatura`, na prévia e na confirmação). Vem antes porque a prévia compara cada linha com as compras daquele
  cartão. O que o arquivo diz de si (`deCartao`) serve só para avisar quando não combina com a escolha.
- **"Parcela 2/10" na descrição** vira a parcela daquele lançamento. As outras não são criadas: chegam com a
  fatura de cada mês, e criar aqui duplicaria o que já foi importado. Só com a palavra "parcela" (ou "parc"),
  porque um "02/10" sozinho pode ser uma data. Se o banco repete o dia da compra em todas as faturas, a data é
  ajustada para o mês da parcela.
- **"Talvez já lançado" no cartão** compara o valor e aceita até 3 dias de diferença (nas parceladas, o número da
  parcela), na fatura escolhida e nas vizinhas.
- **`FORA_DO_CARTAO`:** a compra já está no app, mas sem cartão (importada antes desta versão, por exemplo).
  Chega marcada, e confirmar **leva o lançamento que existe** para o cartão, com a categoria que ele já tinha.
- **`PAGAMENTO_DA_FATURA`:** o pagamento, no extrato da conta de quem tem cartão ou na própria fatura, chega
  desmarcado. É reconhecido por palavras, e só quando não sobra o nome de outra empresa ("Pagamento fatura
  Operadora" continua sendo uma conta normal).
- **Custo aceito:** um lançamento no débito com o mesmo dia e o mesmo valor de uma compra da fatura é
  confundido com ela. O motivo aparece na revisão, e a pessoa desmarca.
