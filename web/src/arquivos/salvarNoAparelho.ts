/**
 * Entrega um arquivo para a pessoa salvar (#269): o navegador baixa o `Blob` com o nome dado,
 * como num link de download.
 *
 * Um link temporário (`<a download>`) aponta para o arquivo na memória (`createObjectURL`), é
 * clicado e some. A memória do arquivo é liberada logo depois (`revokeObjectURL`); o adiamento
 * dá tempo para o navegador começar o download, que em alguns navegadores não é na hora.
 */
export function salvarNoAparelho(conteudo: Blob, nome: string): void {
  const endereco = URL.createObjectURL(conteudo)
  const link = document.createElement('a')
  link.href = endereco
  link.download = nome
  link.hidden = true
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(endereco), 1000)
}
