import { Link } from 'react-router'
import { Contato, Documento } from '../documentos/Documento.tsx'

/** Termos de uso (#367). A data da versão fica em documentos/contato.ts. */
export function TermosDeUsoPagina() {
  return (
    <Documento titulo="Termos de uso">
      <p>
        Estas são as regras para usar o Guardá. Ao criar uma conta, você
        concorda com elas.
      </p>

      <h2>O que é o Guardá</h2>
      <p>
        É um aplicativo para anotar receitas, despesas e contas. É um projeto
        pessoal de Igor Pacheco, gratuito, e não é um banco: ele não movimenta
        dinheiro, não paga contas e não se conecta ao seu banco.
      </p>

      <h2>Sua conta</h2>
      <ul>
        <li>Você precisa ter 18 anos ou mais.</li>
        <li>
          Use um e-mail seu: é por ele que você confirma a conta e recupera a
          senha.
        </li>
        <li>
          Cuide da sua senha e não a divida com ninguém. Se achar que alguém a
          descobriu, troque-a: os outros aparelhos saem da conta.
        </li>
        <li>
          Você pode exportar seus dados e excluir a conta quando quiser, sem dar
          motivo.
        </li>
      </ul>

      <h2>O que você registra</h2>
      <p>
        Os lançamentos são seus, e quem confere se estão certos é você. Os
        totais e gráficos dependem do que foi anotado e servem para organização.
        Eles não são aconselhamento financeiro nem documento contábil ou fiscal.
      </p>

      <h2>O que não pode</h2>
      <ul>
        <li>Tentar entrar na conta de outra pessoa ou ver os dados dela.</li>
        <li>
          Atacar, sobrecarregar ou usar robôs no app. Achou uma falha de
          segurança? Conte para nós antes de contar para os outros, e não acesse
          dados que não são seus.
        </li>
        <li>Criar contas em nome de outra pessoa ou em série.</li>
        <li>Usar o app para algo ilegal.</li>
      </ul>
      <p>
        Uma conta que faça isso pode ser bloqueada ou excluída. Sempre que
        possível, avisamos antes.
      </p>

      <h2>Funcionamento</h2>
      <p>
        Cuidamos para o app ficar no ar e para os dados não se perderem, com
        cópias de segurança diárias. Mas é um projeto de uma pessoa só: ele pode
        parar para manutenção, ter erros ou ficar fora do ar, e não há garantia
        de funcionamento sem interrupção. Exporte seus dados de tempos em tempos
        se eles forem importantes para você.
      </p>
      <p>
        Se um dia o Guardá acabar, avisamos por e-mail com pelo menos 30 dias de
        antecedência, para você exportar tudo.
      </p>
      <p>Nada nestes termos tira direitos que a lei garante a você.</p>

      <h2>O código e a marca</h2>
      <p>
        O código do Guardá é público, sob a licença{' '}
        <a
          href="https://polyformproject.org/licenses/noncommercial/1.0.0"
          target="_blank"
          rel="noreferrer"
        >
          PolyForm Noncommercial 1.0.0
        </a>
        : dá para ler, estudar e usar sem fins comerciais. O nome, a logo e o
        lobo-guará do app não entram nessa permissão.
      </p>

      <h2>Mudanças e contato</h2>
      <p>
        Se uma regra importante mudar, avisamos no app antes de valer. Se você
        não concordar, pode exportar seus dados e excluir a conta. Valem as leis
        do Brasil.
      </p>
      <p>
        Dúvidas? Escreva para <Contato />. Sobre os seus dados, veja a{' '}
        <Link to="/privacidade">Política de privacidade</Link>.
      </p>
    </Documento>
  )
}
