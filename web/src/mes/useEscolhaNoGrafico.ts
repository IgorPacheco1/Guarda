import {
  useRef,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
} from 'react'
import { posicaoNoGrafico, posicaoPelaTecla } from './escolhaNoGrafico.ts'

/**
 * Escolher uma barra do gráfico com o dedo, o mouse ou o teclado (#397, #399). Devolve as
 * propriedades do elemento que tem as barras. Para o teclado e o leitor de tela, ele é um controle
 * deslizante (`slider`) que anda de barra em barra.
 *
 * No toque, quem escolhe é o clique (soltar o dedo) ou arrastar de lado. Encostar para rolar a
 * página não muda a escolha: o `touch-action: pan-y` do estilo deixa a rolagem com o navegador.
 * Um gráfico que rola para o lado desliga o arrastar, porque ali o gesto é para rolar.
 */
export function useEscolhaNoGrafico({
  posicao,
  quantidade,
  salto,
  arrastar = true,
  aoEscolher,
}: {
  posicao: number
  quantidade: number
  salto: number
  arrastar?: boolean
  aoEscolher: (posicao: number) => void
}) {
  const inicio = useRef<{ x: number; y: number } | null>(null)

  function escolherEm(evento: MouseEvent<HTMLDivElement>) {
    const area = evento.currentTarget.getBoundingClientRect()
    aoEscolher(posicaoNoGrafico(evento.clientX, area, quantidade))
  }

  const soltar = () => {
    inicio.current = null
  }

  return {
    role: 'slider',
    tabIndex: 0,
    'aria-valuemin': 1,
    'aria-valuemax': quantidade,
    'aria-valuenow': posicao + 1,
    onClick: escolherEm,
    onKeyDown(evento: KeyboardEvent<HTMLDivElement>) {
      const nova = posicaoPelaTecla(evento.key, posicao, quantidade, salto)
      if (nova === null) return
      evento.preventDefault() // senão a página rola junto
      aoEscolher(nova)
    },
    onPointerDown(evento: PointerEvent<HTMLDivElement>) {
      if (arrastar) inicio.current = { x: evento.clientX, y: evento.clientY }
    },
    onPointerMove(evento: PointerEvent<HTMLDivElement>) {
      if (!inicio.current) return
      const deLado = Math.abs(evento.clientX - inicio.current.x)
      const paraBaixo = Math.abs(evento.clientY - inicio.current.y)
      if (deLado > paraBaixo) escolherEm(evento)
    },
    onPointerUp: soltar,
    onPointerCancel: soltar,
    onPointerLeave: soltar,
  }
}
