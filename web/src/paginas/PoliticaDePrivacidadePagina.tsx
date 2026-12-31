import { Link } from 'react-router'
import { Contato, Documento } from '../documentos/Documento.tsx'

/**
 * Política de privacidade (#367, LGPD). O texto descreve o que o app faz de verdade: ao mudar o que é
 * guardado, por quanto tempo ou com quem é dividido, mude aqui e a data em documentos/contato.ts.
 */
export function PoliticaDePrivacidadePagina() {
  return (
    <Documento titulo="Política de privacidade">
      <p>
        Esta página explica quais dados o Guardá guarda, para quê, por quanto
        tempo e o que você pode fazer com eles. O resumo: guardamos só o que o
        app precisa para funcionar, não vendemos nada e não mostramos anúncio.
      </p>

      <h2>Quem cuida dos seus dados</h2>
      <p>
        O Guardá é um projeto pessoal de Igor Pacheco, que decide como os dados
        são tratados (a lei chama isso de “controlador”). Para qualquer assunto
        sobre os seus dados, escreva para <Contato />.
      </p>

      <h2>O que guardamos e para quê</h2>
      <ul>
        <li>
          <strong>Sua conta:</strong> nome, e-mail, a cor do avatar e a senha,
          que é transformada num código que ninguém consegue ler, nem nós. Serve
          para você entrar e para mandarmos os e-mails da conta.
        </li>
        <li>
          <strong>O que você registra:</strong> lançamentos, categorias e contas
          a pagar e a receber. Servem para o app funcionar, e ninguém os analisa
          para outro fim.
        </li>
        <li>
          <strong>Seus cartões de crédito:</strong> o apelido, a cor, os dias de
          fechamento e de vencimento, o limite (se você informar), as compras e
          quais faturas você marcou como pagas. Servem para mostrar quanto vem
          em cada fatura.{' '}
          <strong>
            Nunca pedimos nem guardamos o número, a validade ou o código do
            cartão
          </strong>
          , e o apelido recusa um número de cartão digitado por engano.
        </li>
        <li>
          <strong>O extrato ou a fatura que você importa:</strong> é lido e
          descartado na hora. Ficam só os lançamentos que você confirmar.
        </li>
        <li>
          <strong>Segurança:</strong> o endereço de internet (IP) e as
          tentativas de entrar, para barrar robôs e quem tenta adivinhar senhas.
        </li>
      </ul>
      <p>
        Não pedimos CPF, foto, localização, contatos, dados do cartão que sirvam
        para comprar nem a senha do seu banco. Evite escrever dados de outras
        pessoas ou informações de saúde nas descrições: o app não precisa delas.
      </p>
      <p>
        Pela Lei Geral de Proteção de Dados (LGPD), usamos os dados da conta e
        dos lançamentos para cumprir o que o app promete a você (execução de
        contrato), e os de segurança por legítimo interesse, para proteger as
        contas.
      </p>

      <h2>Quem mais recebe dados</h2>
      <p>
        Não vendemos nem emprestamos os seus dados. Alguns serviços trabalham
        para o Guardá e recebem só o necessário:
      </p>
      <ul>
        <li>
          <strong>Hospedagem:</strong> o servidor onde o app e o banco de dados
          rodam fica no Brasil, em São Paulo.
        </li>
        <li>
          <strong>Cloudflare:</strong> fica entre você e o servidor, para
          proteger o app de ataques, e confere se quem cria conta ou pede uma
          senha nova é uma pessoa. Recebe o seu IP e dados do navegador, e tudo
          o que o app envia e recebe passa por ele. Também guarda as cópias de
          segurança, que vão criptografadas com uma chave que ele não tem.
        </li>
        <li>
          <strong>Brevo:</strong> entrega os e-mails da conta. Recebe o seu
          e-mail e o texto da mensagem, nunca os seus lançamentos.
        </li>
      </ul>
      <p>
        O Cloudflare é uma empresa dos Estados Unidos, com servidores em vários
        países, e a Brevo é da França. Por isso, esses dados podem passar por
        fora do Brasil. Também entregamos dados se uma ordem judicial obrigar.
      </p>

      <h2>Cookies e dados no seu aparelho</h2>
      <ul>
        <li>
          O Guardá usa <strong>um cookie</strong>, o que mantém você na conta. O
          Cloudflare pode usar um cookie próprio, só de segurança. Não há
          cookies de anúncio nem de estatística.
        </li>
        <li>
          No aparelho ficam as suas preferências, seu nome e e-mail, a lista de
          categorias, os lançamentos que ainda não foram enviados e, com “Ver
          sem internet” ligado, uma cópia criptografada dos últimos 12 meses,
          com os seus cartões e as faturas. Sair da conta apaga tudo isso.
        </li>
      </ul>

      <h2>Por quanto tempo</h2>
      <ul>
        <li>
          <strong>Conta e lançamentos:</strong> enquanto a conta existir.
          Excluir a conta apaga tudo do banco de dados na hora.
        </li>
        <li>
          <strong>Cadastro sem o e-mail confirmado:</strong> depois de 7 dias, é
          apagado na próxima limpeza.
        </li>
        <li>
          <strong>Cópias de segurança:</strong> cada uma é apagada em até 35
          dias. É o tempo que uma conta excluída ainda pode existir nelas.
        </li>
        <li>
          <strong>Acesso:</strong> a sessão termina quando você sai ou depois de
          30 dias sem usar o app.
        </li>
        <li>
          <strong>Segurança:</strong> o IP fica na memória do servidor por
          poucas horas. As tentativas de entrar são guardadas em código, sem
          mostrar o IP nem o e-mail, e deixam de valer em 15 minutos.
        </li>
      </ul>

      <h2>Seus direitos</h2>
      <p>No próprio app, na aba Conta, você pode:</p>
      <ul>
        <li>
          ver e corrigir seu nome, seus lançamentos, suas categorias e seus
          cartões;
        </li>
        <li>levar tudo com você, em “Exportar meus dados”;</li>
        <li>
          excluir a conta e os dados, em “Seus dados e privacidade”, sem pedir a
          ninguém.
        </li>
      </ul>
      <p>
        Para o resto (trocar o e-mail, perguntar o que temos sobre você,
        discordar de algum uso, apagar uma conta em que você não consegue
        entrar), escreva para <Contato />. Respondemos em até 15 dias, e podemos
        pedir que você escreva do e-mail da conta, para termos certeza de que é
        você. Se a resposta não resolver, você pode reclamar à Agência Nacional
        de Proteção de Dados (ANPD).
      </p>

      <h2>Como protegemos</h2>
      <p>
        A conexão é sempre criptografada, cada conta só alcança os próprios
        dados, até dentro do banco, e as cópias de segurança são criptografadas.
        Nenhum sistema é à prova de tudo: se acontecer algo com os seus dados
        que possa prejudicar você, avisamos você e a ANPD.
      </p>

      <h2>Idade</h2>
      <p>
        O Guardá é feito para maiores de 18 anos. Se você souber de uma criança
        ou adolescente com conta, escreva para nós, que a conta será excluída.
      </p>

      <h2>Mudanças neste texto</h2>
      <p>
        Se algo importante mudar, avisamos no app antes de valer. A data do
        começo desta página diz de quando é a versão. Veja também os{' '}
        <Link to="/termos">Termos de uso</Link>.
      </p>
    </Documento>
  )
}
