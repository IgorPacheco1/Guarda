import {
  CalendarClock,
  CalendarDays,
  ChartColumn,
  ChevronLeft,
  CirclePlus,
  CreditCard,
  Download,
  Play,
  Search,
  Tags,
  Upload,
  WifiOff,
} from 'lucide-react'
import { Link } from 'react-router'
import { CabecalhoPagina } from '../componentes/CabecalhoPagina.tsx'
import styles from '../conta/Conta.module.css'
import { LinhaDaConta } from '../conta/LinhaDaConta.tsx'

/**
 * "O que o Guardá faz" (#433): todas as funções num lugar só, cada uma levando para a tela dela. Função
 * nova entra aqui também.
 */
export function FuncoesPagina() {
  return (
    <>
      <Link to="/conta" className={styles.voltar}>
        <ChevronLeft size={20} aria-hidden="true" />
        Voltar para a Conta
      </Link>
      <CabecalhoPagina titulo="O que o Guardá faz" />
      <div className={styles.conta}>
        <Link to="/apresentacao" className={styles.linkEmBotao}>
          <Play size={20} aria-hidden="true" />
          Ver a apresentação
        </Link>

        <section className={styles.grupo} aria-labelledby="funcoes-todo-dia">
          <h2 id="funcoes-todo-dia" className={styles.tituloDoGrupo}>
            Todo dia
          </h2>
          <div className={styles.lista}>
            <LinhaDaConta
              icone={CirclePlus}
              cor="laranja"
              titulo="Lançar"
              subtitulo="Gastos e receitas em segundos"
              para="/"
            />
            <LinhaDaConta
              icone={CalendarDays}
              cor="azul"
              titulo="Mês"
              subtitulo="Saldo, gráficos, PDF e esconder os valores"
              para="/mes"
            />
            <LinhaDaConta
              icone={ChartColumn}
              cor="verde"
              titulo="Visão geral"
              subtitulo="Compare um mês com o outro"
              para="/visao-geral"
            />
            <LinhaDaConta
              icone={Search}
              cor="roxo"
              titulo="Buscar"
              subtitulo="Ache um lançamento antigo"
              para="/buscar"
            />
            <LinhaDaConta
              icone={Tags}
              cor="rosa"
              titulo="Categorias"
              subtitulo="Crie as suas, com ícone e cor"
              para="/categorias"
            />
          </div>
        </section>

        <section className={styles.grupo} aria-labelledby="funcoes-vencer">
          <h2 id="funcoes-vencer" className={styles.tituloDoGrupo}>
            O que vai vencer
          </h2>
          <div className={styles.lista}>
            <LinhaDaConta
              icone={CalendarClock}
              cor="laranja"
              titulo="Contas a pagar e a receber"
              subtitulo="O que vence, com aviso e lembrete"
              para="/contas"
            />
            <LinhaDaConta
              icone={CreditCard}
              cor="roxo"
              titulo="Cartões de crédito"
              subtitulo="Parcelas, faturas e datas"
              para="/cartoes"
            />
          </div>
        </section>

        <section className={styles.grupo} aria-labelledby="funcoes-dados">
          <h2 id="funcoes-dados" className={styles.tituloDoGrupo}>
            Seus dados
          </h2>
          <div className={styles.lista}>
            <LinhaDaConta
              icone={Upload}
              cor="turquesa"
              titulo="Importar extrato ou fatura"
              subtitulo="Arquivo OFX, ou CSV do Nubank"
              para="/conta/importar"
            />
            <LinhaDaConta
              icone={WifiOff}
              cor="amarelo"
              titulo="Usar sem internet"
              subtitulo="Lance e consulte sem conexão"
              para="/conta/aparelho"
            />
            <LinhaDaConta
              icone={Download}
              cor="anil"
              titulo="Exportar meus dados"
              subtitulo="Tudo em planilha, quando quiser"
              para="/conta/exportar"
            />
          </div>
        </section>
      </div>
    </>
  )
}
