import type { Meta } from '../api/tipos.ts'
import { mesAtual } from '../formatacao/datas.ts'
import { Valor } from '../mes/Valor.tsx'
import { nomeDoPrazo } from './situacao.ts'

/** Como a pessoa está em relação ao prazo: "Guarde R$ 257,15 por mês até julho". */
export function RitmoDaMeta({ meta }: { meta: Meta }) {
  if (meta.alcancada) return <>Você chegou lá!</>
  if (meta.prazo === null) return <>Sem prazo</>
  const prazo = nomeDoPrazo(meta.prazo, mesAtual())
  if (meta.porMes === null) return <>O prazo era {prazo}</>
  return (
    <>
      Guarde <Valor valor={meta.porMes} /> por mês até {prazo}
    </>
  )
}
