# ADR-0035: Limites de requisições e de criação de contas em memória

- **Status:** Aceita
- **Data:** 2026-11-23

## Contexto

Hoje só o login tem limite (5 falhas por e-mail e 20 por IP a cada 15 minutos, ADR-0022). Faltam:
- um **limite geral**, para ninguém (pessoa ou bot) fazer milhares de requisições por minuto, o que
  sobrecarrega o servidor e, na Produção, aumenta a fatura;
- um **limite de criação de contas**, para um bot não criar centenas de contas falsas (limite aceito
  no M5, ADR-0020).

O planejamento do M7 (#246) também decidiu que a Produção roda com **no máximo um servidor** (uma
instância), como proteção de custo.

## Decisão

1. **Contagem em memória, com código nosso**, sem biblioteca nova: uma janela por IP que conta as
   requisições e é descartada quando expira.
2. **Limite geral:** 120 requisições por minuto por IP, em toda a API (`/api/**`). O
   `/actuator/health` fica de fora.
3. **Limite de cadastro:** 3 contas novas por IP a cada hora (`POST /api/v1/auth/cadastro`). Conta a
   tentativa que cria a conta, não as que falham na validação.
4. **Resposta `429 Too Many Requests`** em `ProblemDetail`, com `Retry-After` em segundos e os
   cabeçalhos `no-store`/`nosniff`, no mesmo formato do limite de login. O app já trata esse caso.
5. **Valores ajustáveis** em `guarda.limites.*` (`application.yaml`), sem mexer no código.
6. **IP de quem chamou:** por enquanto, o IP da conexão (`getRemoteAddr()`). A leitura do IP real atrás
   do proxy da hospedagem fica pronta por configuração e só é ligada na Produção (M11), junto com a
   lista de proxies confiáveis.

## Por que memória aqui, se o ADR-0022 escolheu o banco

O limite de login conta só as **falhas** de login, que são raras, e precisa sobreviver a reinícios.
O limite geral conta **toda** requisição: no banco, seria uma escrita a mais em cada chamada, só
para contar. Em memória, o custo é desprezível, e as duas limitações da memória não pesam aqui:
- **zera ao reiniciar:** o pior caso é um bot ganhar uma nova janela depois de um reinício;
- **não vale com mais de um servidor:** a Produção roda com no máximo um.

## Alternativas consideradas

- **Bucket4j (biblioteca):** mais completa, mas é dependência nova para uma regra pequena.
- **Contagem no banco:** sobrevive a reinícios e vale com vários servidores, mas custa uma escrita em
  toda requisição.
- **Só no proxy ou CDN da hospedagem (por exemplo, Cloudflare):** entra também na Produção, como
  primeira barreira, mas o app não deve depender só da infraestrutura.

## Consequências

- Positivas: teto de requisições por IP e de contas novas, sem dependência nova e sem custo no banco.
- Negativas / custos assumidos:
  - A contagem zera quando o servidor reinicia ou dorme.
  - Com mais de um servidor, o limite vira "por servidor"; se a Produção mudar para várias
    instâncias, revisar este ADR (contagem no banco ou num cache compartilhado).
  - Atrás de um proxy, até a configuração do M11, todos os acessos parecem vir do mesmo IP. Por isso
    a leitura do IP real precisa ser ligada junto com a hospedagem.
  - Uma rede compartilhada (escola, empresa) divide os mesmos 120 por minuto; o valor tem folga para
    isso e pode ser ajustado.

## Atualização (2026-11-25, #250)

- **Janela fixa.** A contagem abre uma janela na primeira requisição do IP e recomeça do zero quando
  ela vence (`limites/JanelaDeContagem`). A janela deslizante do login (ADR-0022) guardaria o
  horário de cada requisição; a fixa guarda só o início e o total. O custo aceito: na virada da
  janela, alguém pode chegar perto do dobro do máximo em pouco tempo. As janelas vencidas são
  apagadas uma vez a cada janela, para a memória não crescer com IPs que não voltam.
- **O filtro roda antes do Spring Security** (ordem -101; o Spring Security é -100). Assim conta
  também quem não está logado ou não tem o token CSRF, e recusa o excesso sem carregar a sessão do
  banco. A recusa passa pelo mesmo tratador de erros da API (ProblemDetail).
- **Cadastro no `auth/CadastroService`**, como o login no `LoginService`: confere o limite, cadastra
  e só então conta. Erro de validação (400) e e-mail repetido (409) não contam.
- **Testes:** todos chamam a API do mesmo IP. Os contadores são zerados antes de cada teste
  (`LimitesNosTestesTestExecutionListener`), e os testes rodam com os valores reais da configuração.
- **IP real atrás do proxy (item 6):** no M11, ligar `server.forward-headers-strategy` junto com a
  lista de proxies confiáveis. O código não muda: o `getRemoteAddr()` passa a devolver o IP real.

## Atualização (2026-12-17, M11)

- **IP real atrás do proxy:** na produção o app fica atrás do Cloudflare e do Caddy (ADR-0042). O
  Caddy aceita só conexões do Cloudflare, lê o IP da pessoa no cabeçalho dele e repassa para a API;
  a API lê o IP com `server.request.header.forwarded.strategy: web-server` (o nome novo, no Spring
  Boot 4.2, do `server.forward-headers-strategy` citado acima) e só confia em conexões de redes
  privadas, como a do Docker. Um `X-Forwarded-For` enviado por quem está de fora não é aceito.
  Implementado na #360, com testes no Tomcat de verdade (`IpRealAtrasDoProxyTests`).
- **Limites novos:** os envios de e-mail (confirmação e "esqueci a senha") ganham limite por e-mail e
  por IP (ADR-0043), e o cadastro e o "esqueci a senha" passam também pelo Turnstile (ADR-0044).
- **2026-12-23 (#364):** cadastrar um e-mail que já tem conta também gasta a cota, porque a resposta não
  mostra mais essa diferença (ADR-0043). O reenvio do link não tem um limite próprio por IP: ele só manda
  e-mail para contas ainda não confirmadas, que já são limitadas a 3 por hora por IP, até 5 por endereço.
- **2026-12-24 (#365):** "esqueci a senha" aceita 10 pedidos por IP a cada hora. Todo pedido conta, tenha o
  e-mail conta ou não, para a resposta `429` também não revelar nada.
- **2026-12-24 (#368, revisão do M11):** no IPv6, os limites contam a **rede /64**, e não o endereço
  (`limites/IpDeOrigem`). Uma conexão comum recebe pelo menos um bloco desses, e trocar de endereço dentro
  dele escaparia de todos os limites por IP, inclusive o de login (ADR-0022).
