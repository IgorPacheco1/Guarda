/**
 * Abre um arquivo no próprio aparelho, em vez de baixar (#310): no iPhone, no iPad e no Safari do
 * Mac, abrir um `.ics` mostra o calendário com "Adicionar todos". A página navega para o arquivo
 * na memória (`createObjectURL`); o sistema mostra a tela dele por cima do app.
 */
export function abrirNoAparelho(conteudo: Blob): void {
  const endereco = URL.createObjectURL(conteudo)
  window.location.assign(endereco)
  // Tempo para o sistema ler o arquivo antes de a memória ser liberada.
  setTimeout(() => URL.revokeObjectURL(endereco), 60_000)
}
