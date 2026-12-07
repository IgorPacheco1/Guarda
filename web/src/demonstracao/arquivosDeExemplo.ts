/**
 * Arquivos fixos que a demonstração devolve no lugar dos que o servidor monta (#269): na
 * demonstração não há servidor, e os dados são de exemplo.
 */

/**
 * Um `.zip` com um LEIAME.txt dizendo que é um exemplo (gerado uma vez e guardado em base64).
 * No app de verdade, a exportação traz transacoes.csv e categorias.csv (ADR-0036).
 */
const ZIP_DE_EXEMPLO_BASE64 =
  'UEsDBBQAAAAIAAAAIVy4U9W+nQAAANgAAAAKAAAATEVJQU1FLnR4dFWMsQ3CMBBFe0ve4Q+AMgA1iI4dTvYJIsU+47OjiG0QRURNSUHhgVgBRdCkecXTf//zeu84SNSSqc3tLvCCQ6Xs280aa/ZaGJQvtR8F7QFtT9QAnjikQbaIBL/u44Jzu8GTF4VnjJw9ee6sOQoopQ0IPCXJ5Z+UTNcFUckJa+d0BMNR4ZPknn7CSUCR5VIUylUxUGwzBY5FdL235gtQSwECFAMUAAAACAAAACFcuFPVvp0AAADYAAAACgAAAAAAAAAAAAAAgAEAAAAATEVJQU1FLnR4dFBLBQYAAAAAAQABADgAAADFAAAAAAA='

export function zipDeExemplo(): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(atob(ZIP_DE_EXEMPLO_BASE64), (letra) =>
    letra.charCodeAt(0),
  )
}
