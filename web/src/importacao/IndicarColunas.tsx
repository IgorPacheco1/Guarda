import { useId, useState, type FormEvent } from 'react'
import { fazerPrevia, type FaturaDoArquivo } from '../api/importacao.ts'
import type { PreviaDaImportacao } from '../api/tipos.ts'
import formulario from '../componentes/Formulario.module.css'
import conta from '../conta/Conta.module.css'
import styles from './Importacao.module.css'
import { letraDaColuna, palpiteDasColunas } from './colunas.ts'
import { mensagemDaImportacao } from './mensagens.ts'

type Props = {
  arquivo: File
  primeirasLinhas: string[][]
  naFatura: FaturaDoArquivo | null
  aoLer: (previa: PreviaDaImportacao) => void
}

/**
 * Passo para um CSV que o servidor não reconheceu (#277, #274): mostra as primeiras linhas e
 * pergunta qual coluna é a data, a descrição e o valor, e com que sinal vem a despesa.
 */
export function IndicarColunas({
  arquivo,
  primeirasLinhas,
  naFatura,
  aoLer,
}: Props) {
  const id = useId()
  const colunas = Math.max(...primeirasLinhas.map((linha) => linha.length))
  // A segunda linha costuma ser o primeiro lançamento (a primeira é o cabeçalho).
  const amostra = primeirasLinhas[1] ?? primeirasLinhas[0]
  const palpite = palpiteDasColunas(amostra)
  const [data, setData] = useState(palpite.data)
  const [descricao, setDescricao] = useState(palpite.descricao)
  const [valor, setValor] = useState(palpite.valor)
  const [despesaNegativa, setDespesaNegativa] = useState(!naFatura)
  const [lendo, setLendo] = useState(false)
  const [erro, setErro] = useState<string>()

  const opcoes = Array.from({ length: colunas }, (_, indice) => ({
    indice,
    texto: `Coluna ${letraDaColuna(indice)}${amostra[indice] ? ` (${amostra[indice]})` : ''}`,
  }))

  async function aoEnviar(evento: FormEvent) {
    evento.preventDefault()
    if (new Set([data, descricao, valor]).size < 3) {
      setErro('Escolha colunas diferentes para a data, a descrição e o valor.')
      return
    }
    setErro(undefined)
    setLendo(true)
    try {
      aoLer(
        await fazerPrevia(
          arquivo,
          { data, descricao, valor, despesaNegativa },
          naFatura,
        ),
      )
    } catch (falha) {
      setErro(mensagemDaImportacao(falha))
    } finally {
      setLendo(false)
    }
  }

  const campos = [
    { rotulo: 'Data', valor: data, aoMudar: setData },
    { rotulo: 'Descrição', valor: descricao, aoMudar: setDescricao },
    { rotulo: 'Valor', valor: valor, aoMudar: setValor },
  ]

  return (
    <form
      className={formulario.formulario}
      onSubmit={(e) => void aoEnviar(e)}
      noValidate
    >
      <p className={conta.texto}>
        Não reconhecemos o formato deste CSV. Diga onde está cada informação e
        seguimos para a revisão.
      </p>

      {/* Rola de lado em telas estreitas; o foco do teclado também chega aqui. */}
      <div
        className={styles.tabela}
        role="region"
        aria-labelledby={`${id}-amostra`}
        tabIndex={0}
      >
        <table>
          <caption id={`${id}-amostra`}>Primeiras linhas do arquivo</caption>
          <thead>
            <tr>
              {opcoes.map((opcao) => (
                <th key={opcao.indice} scope="col">
                  {letraDaColuna(opcao.indice)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {primeirasLinhas.map((linha, numero) => (
              <tr key={numero}>
                {opcoes.map((opcao) => (
                  <td key={opcao.indice}>{linha[opcao.indice] ?? ''}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {campos.map((campo) => (
        <div key={campo.rotulo} className={formulario.campoComRotulo}>
          <label
            htmlFor={`${id}-${campo.rotulo}`}
            className={formulario.rotulo}
          >
            {campo.rotulo}
          </label>
          <select
            id={`${id}-${campo.rotulo}`}
            className={formulario.campo}
            value={campo.valor}
            onChange={(evento) => campo.aoMudar(Number(evento.target.value))}
          >
            {opcoes.map((opcao) => (
              <option key={opcao.indice} value={opcao.indice}>
                {opcao.texto}
              </option>
            ))}
          </select>
        </div>
      ))}

      <fieldset className={styles.sinal}>
        <legend className={formulario.rotulo}>
          As despesas vêm com o sinal
        </legend>
        <div className={styles.opcoesDoSinal}>
          {[
            { texto: 'Negativo (−)', negativa: true },
            { texto: 'Positivo (+)', negativa: false },
          ].map((opcao) => (
            <label key={opcao.texto} className={styles.opcaoDoSinal}>
              <input
                type="radio"
                name={`${id}-sinal`}
                checked={despesaNegativa === opcao.negativa}
                onChange={() => setDespesaNegativa(opcao.negativa)}
              />
              {opcao.texto}
            </label>
          ))}
        </div>
      </fieldset>

      {erro && (
        <p className={formulario.erro} role="alert">
          {erro}
        </p>
      )}
      <div className={formulario.botoes}>
        <button
          type="submit"
          className={`${formulario.botaoPrincipal} ${formulario.botaoLargo}`}
          disabled={lendo}
        >
          {lendo ? 'Lendo o extrato…' : 'Continuar para a revisão'}
        </button>
      </div>
    </form>
  )
}
