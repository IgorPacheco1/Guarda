import { mesValido, mesVizinho, type Mes } from '../formatacao/datas.ts'

/** As escolhas rápidas do prazo. "Outro" abre o mês e o ano. */
export type OpcaoDePrazo = 'sem' | 'seis' | 'um' | 'dois' | 'outro'

export const OPCOES_DE_PRAZO: [OpcaoDePrazo, string][] = [
  ['sem', 'Sem prazo'],
  ['seis', '6 meses'],
  ['um', '1 ano'],
  ['dois', '2 anos'],
  ['outro', 'Outro mês'],
]

/** Contando o mês atual: em "6 meses", a pessoa guarda 6 vezes. */
const MESES = { seis: 6, um: 12, dois: 24 }

export function mesDaOpcao(opcao: 'seis' | 'um' | 'dois', mesDeHoje: Mes): Mes {
  return mesVizinho(mesDeHoje, MESES[opcao] - 1)
}

/** Que escolha mostra o prazo já salvo. */
export function opcaoDoPrazo(prazo: Mes | null, mesDeHoje: Mes): OpcaoDePrazo {
  if (prazo === null) return 'sem'
  const rapidas = ['seis', 'um', 'dois'] as const
  return rapidas.find((o) => mesDaOpcao(o, mesDeHoje) === prazo) ?? 'outro'
}

/** O prazo do formulário: um mês, `null` sem prazo, ou `undefined` se falta escolher o mês ou o ano. */
export function prazoEscolhido(
  opcao: OpcaoDePrazo,
  outro: { mes: string; ano: string },
  mesDeHoje: Mes,
): Mes | null | undefined {
  if (opcao === 'sem') return null
  if (opcao !== 'outro') return mesDaOpcao(opcao, mesDeHoje)
  const prazo = `${outro.ano}-${outro.mes}`
  return mesValido(prazo) ? prazo : undefined
}
