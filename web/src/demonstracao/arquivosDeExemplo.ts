/**
 * Arquivos fixos que a demonstração devolve no lugar dos que o servidor monta (#269): na
 * demonstração não há servidor, e os dados são de exemplo.
 */

/**
 * Um `.zip` com um LEIAME.txt dizendo que é um exemplo (gerado uma vez e guardado em base64).
 * No app de verdade, a exportação traz os lançamentos, as categorias e os cartões (ADR-0036).
 */
const ZIP_DE_EXEMPLO_BASE64 =
  'UEsDBBQAAAAIAAAAIVy4U9W+nQAAANgAAAAKAAAATEVJQU1FLnR4dFWMsQ3CMBBFe0ve4Q+AMgA1iI4dTvYJIsU+47OjiG0QRURNSUHhgVgBRdCkecXTf//zeu84SNSSqc3tLvCCQ6Xs280aa/ZaGJQvtR8F7QFtT9QAnjikQbaIBL/u44Jzu8GTF4VnjJw9ee6sOQoopQ0IPCXJ5Z+UTNcFUckJa+d0BMNR4ZPknn7CSUCR5VIUylUxUGwzBY5FdL235gtQSwECFAMUAAAACAAAACFcuFPVvp0AAADYAAAACgAAAAAAAAAAAAAAgAEAAAAATEVJQU1FLnR4dFBLBQYAAAAAAQABADgAAADFAAAAAAA='

export function zipDeExemplo(): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(atob(ZIP_DE_EXEMPLO_BASE64), (letra) =>
    letra.charCodeAt(0),
  )
}

/**
 * Um PDF de uma página dizendo que é um exemplo (#271), escrito à mão e guardado em base64. No app
 * de verdade, o PDF traz o resumo, as categorias e os lançamentos do mês (ADR-0037).
 */
const PDF_DE_EXEMPLO_BASE64 =
  'JVBERi0xLjQKMSAwIG9iago8PCAvVHlwZSAvQ2F0YWxvZyAvUGFnZXMgMiAwIFIgPj4KZW5kb2JqCjIgMCBvYmoKPDwgL1R5cGUgL1BhZ2VzIC9LaWRzIFszIDAgUl0gL0NvdW50IDEgPj4KZW5kb2JqCjMgMCBvYmoKPDwgL1R5cGUgL1BhZ2UgL1BhcmVudCAyIDAgUiAvTWVkaWFCb3ggWzAgMCA1OTUgODQyXSAvUmVzb3VyY2VzIDw8IC9Gb250IDw8IC9GMSA0IDAgUiA+PiA+PiAvQ29udGVudHMgNSAwIFIgPj4KZW5kb2JqCjQgMCBvYmoKPDwgL1R5cGUgL0ZvbnQgL1N1YnR5cGUgL1R5cGUxIC9CYXNlRm9udCAvSGVsdmV0aWNhIC9FbmNvZGluZyAvV2luQW5zaUVuY29kaW5nID4+CmVuZG9iago1IDAgb2JqCjw8IC9MZW5ndGggMTUzID4+CnN0cmVhbQpCVCAvRjEgMTIgVGYgNDAgNzgwIFRkIChHdWFyZOE6IFBERiBkZSBleGVtcGxvIGRhIGRlbW9uc3RyYefjby4gTm8gYXBwLCBvIFBERiB0cmF6IG8pIFRqIDAgLTE4IFRkICggcmVzdW1vLCBhcyBjYXRlZ29yaWFzIGUgb3MgbGFu52FtZW50b3MgZG8gbepzLikgVGogRVQKZW5kc3RyZWFtCmVuZG9iagp4cmVmCjAgNgowMDAwMDAwMDAwIDY1NTM1IGYgCjAwMDAwMDAwMDkgMDAwMDAgbiAKMDAwMDAwMDA1OCAwMDAwMCBuIAowMDAwMDAwMTE1IDAwMDAwIG4gCjAwMDAwMDAyNDEgMDAwMDAgbiAKMDAwMDAwMDMzOCAwMDAwMCBuIAp0cmFpbGVyCjw8IC9TaXplIDYgL1Jvb3QgMSAwIFIgPj4Kc3RhcnR4cmVmCjU0MgolJUVPRgo='

export function pdfDeExemplo(): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(atob(PDF_DE_EXEMPLO_BASE64), (letra) =>
    letra.charCodeAt(0),
  )
}
