# Fontes do PDF

A Manrope, a mesma fonte do app, embutida no PDF do mês (ADR-0037, #270).

- `Manrope-Medium.ttf` (peso 500) e `Manrope-Bold.ttf` (peso 700): versões fixas da fonte variável
  `Manrope[wght].ttf` do repositório [google/fonts](https://github.com/google/fonts/tree/main/ofl/manrope),
  geradas com `fonttools varLib.instancer` (`wght=500` e `wght=700`, `--static --update-name-table`).
  O OpenPDF não lê fontes variáveis.
- Licença: SIL Open Font License 1.1 (`Manrope-OFL.txt`), que permite embutir e redistribuir a fonte.
