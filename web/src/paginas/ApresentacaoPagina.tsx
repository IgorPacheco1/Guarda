import { useNavigate } from 'react-router'
import { Apresentacao } from '../apresentacao/Apresentacao.tsx'
import { salvarEdicaoVista } from '../apresentacao/edicoes.ts'
import { PASSOS } from '../apresentacao/passos.tsx'

/** A apresentação inteira, para rever a partir de "O que o Guardá faz" (#433). */
export function ApresentacaoPagina() {
  const navegar = useNavigate()
  return (
    <Apresentacao
      passos={PASSOS}
      textoDoFim="Concluir"
      aoTerminar={() => {
        salvarEdicaoVista()
        void navegar('/conta/funcoes', { replace: true })
      }}
    />
  )
}
