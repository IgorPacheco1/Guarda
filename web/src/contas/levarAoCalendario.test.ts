import { afterEach, describe, expect, it, vi } from 'vitest'
import * as abrir from '../arquivos/abrirNoAparelho.ts'
import * as salvar from '../arquivos/salvarNoAparelho.ts'
import {
  escolherCaminho,
  levarAoCalendario,
  type Aparelho,
} from './levarAoCalendario.ts'

vi.mock('../arquivos/abrirNoAparelho.ts', () => ({ abrirNoAparelho: vi.fn() }))
vi.mock('../arquivos/salvarNoAparelho.ts', () => ({
  salvarNoAparelho: vi.fn(),
}))

const ANDROID =
  'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0 Mobile Safari/537.36'
const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/19.0 Mobile/15E148 Safari/604.1'
const SAFARI_DO_MAC =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 15_0) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/19.0 Safari/605.1.15'
const CHROME_DO_MAC =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 15_0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0 Safari/537.36'
const WINDOWS =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0 Safari/537.36 Edg/142.0'

function aparelho(dados: Partial<Aparelho>): Aparelho {
  return {
    userAgent: WINDOWS,
    plataforma: 'Win32',
    pontosDeToque: 0,
    compartilhaArquivo: false,
    ...dados,
  }
}

describe('o caminho até o calendário do aparelho (#310)', () => {
  it('Android que compartilha arquivo: compartilhar; sem isso, baixar', () => {
    expect(
      escolherCaminho(
        aparelho({ userAgent: ANDROID, compartilhaArquivo: true }),
      ),
    ).toBe('compartilhar')
    expect(escolherCaminho(aparelho({ userAgent: ANDROID }))).toBe('baixar')
  })

  it('iPhone, iPad (que diz ser Mac, mas tem toque) e Safari do Mac: abrir', () => {
    expect(
      escolherCaminho(
        aparelho({ userAgent: IPHONE, compartilhaArquivo: true }),
      ),
    ).toBe('abrir')
    expect(
      escolherCaminho(
        aparelho({
          userAgent: SAFARI_DO_MAC,
          plataforma: 'MacIntel',
          pontosDeToque: 5,
        }),
      ),
    ).toBe('abrir')
    expect(
      escolherCaminho(
        aparelho({ userAgent: SAFARI_DO_MAC, plataforma: 'MacIntel' }),
      ),
    ).toBe('abrir')
  })

  it('computador (Windows, Chrome do Mac): baixar, mesmo se compartilhar existir', () => {
    expect(escolherCaminho(aparelho({ compartilhaArquivo: true }))).toBe(
      'baixar',
    )
    expect(
      escolherCaminho(
        aparelho({ userAgent: CHROME_DO_MAC, plataforma: 'MacIntel' }),
      ),
    ).toBe('baixar')
  })
})

describe('levar o arquivo (#310)', () => {
  const arquivo = new File(['BEGIN:VCALENDAR'], 'guarda-contas.ics', {
    type: 'text/calendar',
  })

  afterEach(() => {
    vi.mocked(abrir.abrirNoAparelho).mockClear()
    vi.mocked(salvar.salvarNoAparelho).mockClear()
    Reflect.deleteProperty(navigator, 'share')
  })

  function compartilhar(implementacao: () => Promise<void>) {
    const share = vi.fn(implementacao)
    Object.defineProperty(navigator, 'share', {
      value: share,
      configurable: true,
    })
    return share
  }

  it('compartilha o arquivo', async () => {
    const share = compartilhar(() => Promise.resolve())

    expect(await levarAoCalendario(arquivo, 'compartilhar')).toBe(
      'compartilhado',
    )
    expect(share).toHaveBeenCalledWith({
      files: [arquivo],
      title: 'guarda-contas.ics',
    })
    expect(salvar.salvarNoAparelho).not.toHaveBeenCalled()
  })

  it('a pessoa fechou a folha de compartilhar: nada mais acontece', async () => {
    compartilhar(() => Promise.reject(new DOMException('fechou', 'AbortError')))

    expect(await levarAoCalendario(arquivo, 'compartilhar')).toBe('cancelado')
    expect(salvar.salvarNoAparelho).not.toHaveBeenCalled()
  })

  it('o navegador recusou compartilhar: baixa no lugar', async () => {
    compartilhar(() =>
      Promise.reject(new DOMException('demorou', 'NotAllowedError')),
    )

    expect(await levarAoCalendario(arquivo, 'compartilhar')).toBe('baixado')
    expect(salvar.salvarNoAparelho).toHaveBeenCalledWith(
      arquivo,
      'guarda-contas.ics',
    )
  })

  it('abre ou baixa, conforme o caminho', async () => {
    expect(await levarAoCalendario(arquivo, 'abrir')).toBe('aberto')
    expect(abrir.abrirNoAparelho).toHaveBeenCalledWith(arquivo)

    expect(await levarAoCalendario(arquivo, 'baixar')).toBe('baixado')
    expect(salvar.salvarNoAparelho).toHaveBeenCalledWith(
      arquivo,
      'guarda-contas.ics',
    )
  })
})
