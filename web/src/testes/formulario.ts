/**
 * Envio de arquivo nos testes (#277).
 *
 * O FormData e o File do jsdom não são os do Node. Com eles, o fetch do Node 26 calcula errado o
 * tamanho do corpo e o envio falha ("content-length" diferente do corpo), e o MSW também não
 * consegue ler um formulário com arquivo. Num navegador de verdade só existe um de cada, então
 * isso só acontece nos testes. Por isso, nos testes, o fetch monta o corpo `multipart/form-data`
 * à mão, do mesmo jeito que o navegador, e as respostas falsas leem com `lerFormulario`.
 */

const SEPARADOR = '----guarda-testes'

async function bytesDoArquivo(arquivo: Blob): Promise<Uint8Array<ArrayBuffer>> {
  return new Uint8Array(await arquivo.arrayBuffer())
}

async function corpoDoFormulario(
  formulario: FormData,
): Promise<Uint8Array<ArrayBuffer>> {
  const codificador = new TextEncoder()
  const partes: Uint8Array[] = []
  for (const [nome, valor] of formulario.entries()) {
    if (typeof valor === 'string') {
      partes.push(
        codificador.encode(
          `--${SEPARADOR}\r\nContent-Disposition: form-data; name="${nome}"\r\n\r\n${valor}\r\n`,
        ),
      )
    } else {
      partes.push(
        codificador.encode(
          `--${SEPARADOR}\r\nContent-Disposition: form-data; name="${nome}"; filename="${valor.name}"\r\n` +
            `Content-Type: ${valor.type || 'application/octet-stream'}\r\n\r\n`,
        ),
        await bytesDoArquivo(valor),
        codificador.encode('\r\n'),
      )
    }
  }
  partes.push(codificador.encode(`--${SEPARADOR}--\r\n`))
  const corpo = new Uint8Array(
    partes.reduce((soma, parte) => soma + parte.length, 0),
  )
  let posicao = 0
  for (const parte of partes) {
    corpo.set(parte, posicao)
    posicao += parte.length
  }
  return corpo
}

/** Troca o fetch por um que envia o FormData já montado. Devolve como desfazer. */
export function enviarFormularioComoNoNavegador(): () => void {
  const fetchOriginal = globalThis.fetch
  globalThis.fetch = async (endereco, opcoes) => {
    if (opcoes?.body instanceof FormData) {
      const cabecalhos = new Headers(opcoes.headers)
      cabecalhos.set(
        'Content-Type',
        `multipart/form-data; boundary=${SEPARADOR}`,
      )
      opcoes = {
        ...opcoes,
        headers: cabecalhos,
        body: await corpoDoFormulario(opcoes.body),
      }
    }
    return fetchOriginal(endereco, opcoes)
  }
  return () => {
    globalThis.fetch = fetchOriginal
  }
}

/** Um campo do formulário: o texto e, se for arquivo, o nome dele. */
export type CampoRecebido = { texto: string; arquivo?: string }

/** Lê, numa resposta falsa do MSW, o formulário que o app enviou. */
export async function lerFormulario(
  pedido: Request,
): Promise<Map<string, CampoRecebido>> {
  const corpo = await pedido.text()
  const campos = new Map<string, CampoRecebido>()
  for (const parte of corpo.split(`--${SEPARADOR}`)) {
    const fimDoCabecalho = parte.indexOf('\r\n\r\n')
    if (fimDoCabecalho < 0) continue
    const cabecalho = parte.slice(0, fimDoCabecalho)
    const nome = /name="([^"]*)"/.exec(cabecalho)?.[1]
    if (nome === undefined) continue
    campos.set(nome, {
      texto: parte.slice(fimDoCabecalho + 4, parte.lastIndexOf('\r\n')),
      arquivo: /filename="([^"]*)"/.exec(cabecalho)?.[1],
    })
  }
  return campos
}
