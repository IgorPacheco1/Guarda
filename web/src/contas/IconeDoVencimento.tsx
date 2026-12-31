import type { Vencimento } from '../api/tipos.ts'
import { AmostraDoCartao } from '../cartoes/AmostraDoCartao.tsx'
import { IconeDaCategoria } from '../componentes/IconeDaCategoria.tsx'

/** O ícone da categoria da conta ou, na fatura (#409), o cartão na cor dele. */
export function IconeDoVencimento({
  vencimento: { categoria, fatura },
}: {
  vencimento: Vencimento
}) {
  return fatura ? (
    <AmostraDoCartao cor={fatura.cor} />
  ) : (
    <IconeDaCategoria icone={categoria.icone} cor={categoria.cor} />
  )
}
