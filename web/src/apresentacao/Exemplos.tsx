import { Download, Upload, WifiOff, type LucideIcon } from 'lucide-react'
import type { CorDeCategoria } from '../categorias/aparencia.ts'
import { classeDaCor } from '../categorias/corDaCategoria.ts'
import styles from './Apresentacao.module.css'

/*
 * Os desenhos da apresentação (#433): pedaços do próprio app, com valores inventados. São só imagem: quem
 * usa leitor de tela ouve a descrição de cada passo (passos.tsx), e nada aqui é clicável.
 */

export function ExemploDoLancar() {
  return (
    <>
      <span className={styles.legenda}>Despesa, hoje</span>
      <span className={styles.valorGrande}>R$&nbsp;32,90</span>
      <span className={styles.opcoes}>
        <Categoria nome="Mercado" cor="verde" escolhida />
        <Categoria nome="Lazer" cor="roxo" />
        <Categoria nome="Transporte" cor="azul" />
      </span>
      <span className={styles.botaoDeExemplo}>Lançar despesa</span>
    </>
  )
}

function Categoria({
  nome,
  cor,
  escolhida = false,
}: {
  nome: string
  cor: CorDeCategoria
  escolhida?: boolean
}) {
  return (
    <span
      className={`${styles.opcao} ${escolhida ? styles.escolhida : ''} ${classeDaCor(cor)}`}
    >
      <span className={styles.ponto} />
      {nome}
    </span>
  )
}

const FATIAS: {
  nome: string
  cor: CorDeCategoria
  parte: number
  comeco: number
}[] = [
  { nome: 'Moradia', cor: 'coral', parte: 60, comeco: 0 },
  { nome: 'Mercado', cor: 'verde', parte: 27, comeco: 60 },
  { nome: 'Transporte', cor: 'azul', parte: 13, comeco: 87 },
]
/** O espaço entre uma fatia e outra, em % da volta. */
const FOLGA = 1.5

export function ExemploDoMes() {
  return (
    <>
      <span className={styles.topoDoExemplo}>
        <svg className={styles.rosca} viewBox="0 0 120 120">
          {FATIAS.map(({ nome, cor, parte, comeco }) => (
            <circle
              key={nome}
              className={`${styles.fatia} ${classeDaCor(cor)}`}
              cx="60"
              cy="60"
              r="46"
              pathLength="100"
              strokeDasharray={`${parte - FOLGA} ${100 - parte + FOLGA}`}
              strokeDashoffset={-comeco}
              transform="rotate(-90 60 60)"
            />
          ))}
        </svg>
        <span className={styles.textos}>
          <span className={styles.legenda}>Gastos do mês</span>
          <span className={styles.valorMedio}>R$&nbsp;2.000</span>
        </span>
      </span>
      {FATIAS.map(({ nome, cor, parte }) => (
        <Linha key={nome} titulo={nome} valor={`${parte}%`} cor={cor} />
      ))}
    </>
  )
}

export function ExemploDoCartao() {
  return (
    <>
      <span className={styles.topoDoExemplo}>
        <span className={`${styles.cartao} ${classeDaCor('roxo')}`} />
        <span className={styles.textos}>
          <span className={styles.tituloDoExemplo}>Mochila</span>
          <span className={styles.legenda}>R$&nbsp;240,00 em 3x</span>
        </span>
      </span>
      {['Janeiro', 'Fevereiro', 'Março'].map((mes, i) => (
        <Linha
          key={mes}
          titulo={mes}
          detalhe={`Parcela ${i + 1} de 3`}
          valor="R$ 80,00"
        />
      ))}
    </>
  )
}

export function ExemploDasContas() {
  return (
    <>
      <span className={styles.tituloDoExemplo}>Próximas contas</span>
      <Linha
        titulo="Aluguel"
        detalhe="Vence amanhã"
        valor="R$ 1.200,00"
        emDestaque
      />
      <Linha titulo="Internet" detalhe="Vence em 5 dias" valor="R$ 99,90" />
      <Linha
        titulo="Fatura do cartão"
        detalhe="Vence em 8 dias"
        valor="R$ 570,20"
      />
    </>
  )
}

function Linha({
  titulo,
  detalhe,
  valor,
  cor,
  emDestaque = false,
}: {
  titulo: string
  detalhe?: string
  valor: string
  cor?: CorDeCategoria
  emDestaque?: boolean
}) {
  return (
    <span className={styles.linha}>
      {cor && (
        <span className={classeDaCor(cor)}>
          <span className={styles.ponto} />
        </span>
      )}
      <span className={styles.textos}>
        <span className={styles.tituloDaLinha}>{titulo}</span>
        {detalhe && (
          <span className={emDestaque ? styles.urgente : styles.legenda}>
            {detalhe}
          </span>
        )}
      </span>
      <span className={styles.valorDaLinha}>{valor}</span>
    </span>
  )
}

export function ExemploDosDados() {
  return (
    <>
      <Dado
        icone={Upload}
        titulo="Importar o extrato"
        detalhe="OFX de qualquer banco"
      />
      <Dado
        icone={WifiOff}
        titulo="Usar sem internet"
        detalhe="O lançamento é enviado depois"
      />
      <Dado
        icone={Download}
        titulo="Exportar tudo"
        detalhe="Em planilha, num arquivo só"
      />
    </>
  )
}

function Dado({
  icone: Icone,
  titulo,
  detalhe,
}: {
  icone: LucideIcon
  titulo: string
  detalhe: string
}) {
  return (
    <span className={styles.linha}>
      <Icone className={styles.iconeDoDado} size={24} />
      <span className={styles.textos}>
        <span className={styles.tituloDaLinha}>{titulo}</span>
        <span className={styles.legenda}>{detalhe}</span>
      </span>
    </span>
  )
}
