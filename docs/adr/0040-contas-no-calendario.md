# ADR-0040: Contas no calendário (dentro do app e no calendário do aparelho)

- **Status:** Aceita
- **Data:** 2026-12-07

## Contexto

Sem servidor no ar não existe notificação do Guardá (push). Para a pessoa ser lembrada de uma conta, o
caminho é o **calendário do próprio aparelho**, que já avisa sozinho. O autor pediu um calendário "bem
personalizado" e que levar as contas para ele seja **simples, num toque**, sem a pessoa lidar com
arquivo (planejamento na #299). Também foi pedida a visão de calendário dentro do app.

## Decisão

### Dentro do app

1. A tela Contas tem duas visões, **Lista** e **Calendário**, e o app lembra a última escolhida (no
   aparelho). O calendário do mês marca os dias com contas a pagar, a receber e atrasadas, com
   **marcas que não dependem só da cor**, e tocar no dia mostra as contas dele. Usa a mesma consulta dos
   vencimentos da lista (ADR-0039).

### No calendário do aparelho

2. O backend gera um **arquivo iCalendar (`.ics`)**: `GET /api/v1/contas/calendario.ics`, sem
   dependência nova (o formato é texto simples).
3. Cada conta em aberto é **um evento de dia inteiro** com `UID` fixo (onde o calendário respeita o
   `UID`, adicionar de novo atualiza em vez de duplicar), `RRULE` para as que se repetem (`COUNT` nas
   parceladas, contando só as que faltam) e **aviso 1 dia antes, às 9h** (`VALARM`).
   Cada cartão de crédito em uso também é um evento (#409, ADR-0045): mensal, no dia do vencimento da fatura e
   **sem o valor**, que muda todo mês e o calendário não atualiza sozinho.
4. **Personalizado pela pessoa:** quais contas entram (a pagar, a receber ou as duas), valor no título
   ("Pagar Internet · R$ 99,90"; dá para tirar, porque a agenda costuma aparecer na tela bloqueada),
   categoria e parcela na descrição, e o nome do calendário (`X-WR-CALNAME`, padrão "Guardá — Contas").
5. **"Adicionar ao calendário" é um botão só**, e o app escolhe o caminho mais curto do aparelho:
   - no celular, **compartilha o arquivo direto com o app de calendário** (Web Share com arquivo);
   - no iPhone e no Mac, abre o arquivo e o sistema mostra **"Adicionar todos"**;
   - no computador, baixa o arquivo e explica em uma linha como abrir.
6. Texto escapado como manda o formato (vírgula, ponto e vírgula, quebra de linha), linhas dobradas em
   75 bytes, nome do calendário limitado e sem caracteres de controle, `no-store` e nada do conteúdo no
   log.

## Alternativas consideradas

- **Assinatura por link (`webcal://`)**, que atualiza sozinha: é o melhor para a pessoa, mas o
  calendário do aparelho precisa buscar o link num servidor no ar e sem login (com um token no link).
  Fica para depois da Produção (M11).
- **Integração com a API do Google Agenda e do Outlook:** escreveria direto na agenda, mas pede login
  OAuth em cada serviço, credenciais no servidor e revisão dos apps pelo Google e pela Microsoft. Muito
  custo para o ganho, e deixaria o iPhone de fora.
- **Link "adicionar evento" do Google Agenda:** funciona só com um evento por vez.
- **Gerar o `.ics` no app:** possível, mas a regra dos vencimentos e o texto ficariam duplicados no front.

## Consequências

- Positivas: a pessoa é lembrada sem notificação nossa e sem servidor no ar; um toque leva tudo; a
  privacidade da tela bloqueada pode ser escolhida.
- Negativas / custos assumidos:
  - O que foi adicionado **não se atualiza sozinho**: conta nova ou alterada pede tocar de novo no botão
    (até a assinatura por link, depois da Produção).
  - Cada calendário trata o `UID` e a repetição do seu jeito; os testes à mão no Android, no iPhone e no
    computador fazem parte da revisão do M9.
