package io.github.igorpacheco1.guarda.importacao;

import io.github.igorpacheco1.guarda.categoria.TipoCategoria;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.text.Normalizer;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.time.format.ResolverStyle;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * Lê extratos em CSV (#274, ADR-0038): os do Nubank (conta e fatura do cartão), reconhecidos pelo
 * cabeçalho, e qualquer outro CSV com as colunas indicadas pela pessoa ({@link ColunasIndicadas}).
 *
 * <p>Um CSV que não é do Nubank e chega sem as colunas indicadas responde
 * {@link CsvNaoReconhecidoException}, com as primeiras linhas, para a tela perguntar as colunas.
 * Outros bancos entram depois, um layout por vez, aqui.
 *
 * <p>Nada é gravado: o resultado é a lista para a prévia (#275).
 */
@Component
public class LeitorDeCsv {

    static final String NUBANK_CONTA = "nubank-conta";

    /** Conta do Nubank: {@code Data,Valor,Identificador,Descrição}, data {@code dd/MM/aaaa}, saída negativa. */
    private static final List<String> CABECALHO_NUBANK_CONTA = List.of("data", "valor", "identificador", "descricao");

    /** Fatura do Nubank: {@code date,title,amount}, data {@code aaaa-MM-dd}, compra positiva. */
    private static final List<String> CABECALHO_NUBANK_CARTAO = List.of("date", "title", "amount");

    /** Quantas linhas voltam para a tela de indicar as colunas. */
    static final int LINHAS_DE_AMOSTRA = 5;

    /**
     * Quantas colunas e quantos caracteres por célula voltam na amostra (revisão do M8, #279): o
     * bastante para a pessoa reconhecer cada coluna, sem devolver um arquivo malformado inteiro.
     */
    static final int COLUNAS_DE_AMOSTRA = 30;
    static final int TAMANHO_DA_CELULA_DE_AMOSTRA = 60;

    /** As datas que os bancos usam. O ano em quatro dígitos e em posições diferentes impede confusão. */
    private static final List<DateTimeFormatter> FORMATOS_DE_DATA = List.of(
            formato("dd/MM/uuuu"), formato("uuuu-MM-dd"), formato("dd-MM-uuuu"), formato("dd.MM.uuuu"));

    public ExtratoLido ler(byte[] arquivo, ColunasIndicadas colunas) {
        String texto = Textos.decodificar(arquivo);
        if (texto.indexOf('\u0000') >= 0) {
            throw new ExtratoInvalidoException("Este arquivo não é um CSV.");
        }
        List<Linha> linhas = Csv.linhas(texto);
        if (linhas.isEmpty()) {
            throw new ExtratoInvalidoException("O arquivo está vazio.");
        }
        List<String> cabecalho = linhas.getFirst().celulas().stream().map(LeitorDeCsv::normalizar).toList();

        ExtratoLido extrato;
        if (cabecalho.equals(CABECALHO_NUBANK_CONTA)) {
            extrato = nubankConta(linhas);
        } else if (cabecalho.equals(CABECALHO_NUBANK_CARTAO)) {
            extrato = nubankCartao(linhas);
        } else if (colunas != null) {
            extrato = comColunasIndicadas(linhas, colunas);
        } else {
            throw new CsvNaoReconhecidoException(linhas.stream()
                    .limit(LINHAS_DE_AMOSTRA)
                    .map(linha -> linha.celulas().stream()
                            .limit(COLUNAS_DE_AMOSTRA)
                            .map(celula -> Textos.trecho(celula, TAMANHO_DA_CELULA_DE_AMOSTRA))
                            .toList())
                    .toList());
        }
        if (extrato.lancamentos().isEmpty()) {
            throw new ExtratoInvalidoException("O extrato não tem lançamentos.");
        }
        return extrato;
    }

    private static ExtratoLido nubankConta(List<Linha> linhas) {
        List<LancamentoLido> lancamentos = new ArrayList<>();
        for (Linha linha : linhas.subList(1, linhas.size())) {
            linha.exigirColunas(4);
            BigDecimal valor = valor(linha.celula(1), linha.numero());
            if (valor.signum() == 0) {
                continue;
            }
            String identificador = linha.celula(2).strip();
            lancamentos.add(lancamento(data(linha.celula(0), linha.numero()), valor, linha.celula(3),
                    identificador.isEmpty() ? null
                            : new LancamentoLido.Identificacao(NUBANK_CONTA, List.of(identificador))));
        }
        return new ExtratoLido("Nubank, conta", ExtratoLido.Tipo.CONTA, List.copyOf(lancamentos));
    }

    /** Na fatura, a compra vem positiva e o pagamento ou estorno, negativo: o sinal é o contrário da conta. */
    private static ExtratoLido nubankCartao(List<Linha> linhas) {
        List<LancamentoLido> lancamentos = new ArrayList<>();
        for (Linha linha : linhas.subList(1, linhas.size())) {
            linha.exigirColunas(3);
            BigDecimal valor = valor(linha.celula(2), linha.numero());
            if (valor.signum() == 0) {
                continue;
            }
            lancamentos.add(lancamento(data(linha.celula(0), linha.numero()), valor.negate(), linha.celula(1), null));
        }
        return new ExtratoLido("Nubank, cartão", ExtratoLido.Tipo.CARTAO, List.copyOf(lancamentos));
    }

    /**
     * CSV de outro banco, com as colunas que a pessoa indicou. A primeira linha é pulada quando a
     * célula da data não é uma data: é o cabeçalho.
     */
    private static ExtratoLido comColunasIndicadas(List<Linha> linhas, ColunasIndicadas colunas) {
        int maior = Math.max(colunas.data(), Math.max(colunas.descricao(), colunas.valor()));
        List<LancamentoLido> lancamentos = new ArrayList<>();
        for (int i = 0; i < linhas.size(); i++) {
            Linha linha = linhas.get(i);
            if (i == 0 && lerData(linha.celulaOuVazia(colunas.data())) == null) {
                continue;
            }
            linha.exigirColunas(maior + 1);
            BigDecimal valor = valor(linha.celula(colunas.valor()), linha.numero());
            if (valor.signum() == 0) {
                continue;
            }
            lancamentos.add(lancamento(data(linha.celula(colunas.data()), linha.numero()),
                    colunas.despesaNegativa() ? valor : valor.negate(), linha.celula(colunas.descricao()), null));
        }
        return new ExtratoLido("CSV", ExtratoLido.Tipo.DESCONHECIDO, List.copyOf(lancamentos));
    }

    /** {@code valorComSinal}: negativo é despesa, positivo é receita (como na conta e no OFX). */
    private static LancamentoLido lancamento(LocalDate data, BigDecimal valorComSinal, String descricao,
                                             LancamentoLido.Identificacao identificacao) {
        return new LancamentoLido(data, valorComSinal.abs(),
                valorComSinal.signum() < 0 ? TipoCategoria.DESPESA : TipoCategoria.RECEITA,
                Textos.descricao(descricao), identificacao);
    }

    private static LocalDate data(String texto, int numero) {
        LocalDate data = lerData(texto);
        if (data == null) {
            throw new ExtratoInvalidoException("Linha " + numero + ": data inválida ("
                    + Textos.trecho(texto, Textos.TAMANHO_DO_TRECHO) + ").");
        }
        return data;
    }

    private static LocalDate lerData(String texto) {
        String limpo = texto.strip();
        for (DateTimeFormatter formato : FORMATOS_DE_DATA) {
            try {
                return LocalDate.parse(limpo, formato);
            } catch (DateTimeParseException e) {
                // tenta o próximo formato
            }
        }
        return null;
    }

    /**
     * Um valor como os bancos escrevem: {@code -12.50}, {@code -12,50}, {@code 1.234,56},
     * {@code R$ 1.234,56} ou {@code (12,50)} (negativo entre parênteses). Com ponto e vírgula juntos,
     * o último é o decimal. Mais de 2 casas é recusado.
     */
    static BigDecimal valor(String texto, int numero) {
        String limpo = texto.replace("R$", "").replace(" ", "").replace(" ", "").strip();
        boolean entreParenteses = limpo.startsWith("(") && limpo.endsWith(")");
        if (entreParenteses) {
            limpo = "-" + limpo.substring(1, limpo.length() - 1);
        }
        if (!Textos.ehNumero(limpo, Integer.MAX_VALUE)) {
            throw new ExtratoInvalidoException("Linha " + numero + ": valor inválido ("
                    + Textos.trecho(texto, Textos.TAMANHO_DO_TRECHO) + ").");
        }
        int ultimoPonto = limpo.lastIndexOf('.');
        int ultimaVirgula = limpo.lastIndexOf(',');
        int decimal = Math.max(ultimoPonto, ultimaVirgula);
        String numeroSemMilhar = decimal < 0 ? limpo
                : limpo.substring(0, decimal).replace(".", "").replace(",", "") + "." + limpo.substring(decimal + 1);
        BigDecimal valor = new BigDecimal(numeroSemMilhar);
        if (valor.stripTrailingZeros().scale() > 2) {
            throw new ExtratoInvalidoException("Linha " + numero + ": valor com mais de 2 casas ("
                    + Textos.trecho(texto, Textos.TAMANHO_DO_TRECHO) + ").");
        }
        return valor.setScale(2);
    }

    /** {@code Descrição} vira {@code descricao}: o cabeçalho é comparado sem acento e sem maiúscula. */
    static String normalizar(String texto) {
        return Normalizer.normalize(texto, Normalizer.Form.NFD)
                .replaceAll("\\p{M}", "")
                .strip()
                .toLowerCase(Locale.ROOT);
    }

    private static DateTimeFormatter formato(String padrao) {
        return DateTimeFormatter.ofPattern(padrao).withResolverStyle(ResolverStyle.STRICT);
    }

    /** Uma linha do arquivo, com o número dela (contando o cabeçalho) para as mensagens de erro. */
    record Linha(int numero, List<String> celulas) {

        String celula(int indice) {
            return celulas.get(indice);
        }

        String celulaOuVazia(int indice) {
            return indice < celulas.size() ? celulas.get(indice) : "";
        }

        void exigirColunas(int quantidade) {
            if (celulas.size() < quantidade) {
                throw new ExtratoInvalidoException("Linha " + numero + ": faltam colunas (esperava "
                        + quantidade + ", veio " + celulas.size() + ").");
            }
        }
    }

    /**
     * Divide o texto em linhas e células, respeitando aspas: {@code "pão; leite"} é uma célula só,
     * e {@code ""} dentro de aspas é uma aspa. O separador é o que mais aparece no cabeçalho:
     * {@code ;}, {@code ,} ou tab. Linhas em branco são puladas.
     */
    static final class Csv {

        private Csv() {
        }

        static List<Linha> linhas(String texto) {
            char separador = separador(texto);
            List<Linha> linhas = new ArrayList<>();
            List<String> celulas = new ArrayList<>();
            StringBuilder celula = new StringBuilder();
            boolean entreAspas = false;
            int numero = 1;
            int inicioDaLinha = 1;
            for (int i = 0; i < texto.length(); i++) {
                char c = texto.charAt(i);
                if (entreAspas) {
                    if (c == '"' && i + 1 < texto.length() && texto.charAt(i + 1) == '"') {
                        celula.append('"');
                        i++;
                    } else if (c == '"') {
                        entreAspas = false;
                    } else {
                        if (c == '\n') {
                            numero++;
                        }
                        celula.append(c);
                    }
                } else if (c == '"') {
                    entreAspas = true;
                } else if (c == separador) {
                    celulas.add(celula.toString());
                    celula.setLength(0);
                } else if (c == '\n' || c == '\r') {
                    if (c == '\r' && i + 1 < texto.length() && texto.charAt(i + 1) == '\n') {
                        i++;
                    }
                    fecharLinha(linhas, celulas, celula, inicioDaLinha);
                    numero++;
                    inicioDaLinha = numero;
                } else {
                    celula.append(c);
                }
            }
            fecharLinha(linhas, celulas, celula, inicioDaLinha);
            return linhas;
        }

        private static void fecharLinha(List<Linha> linhas, List<String> celulas, StringBuilder celula, int numero) {
            celulas.add(celula.toString());
            celula.setLength(0);
            boolean emBranco = celulas.stream().allMatch(String::isBlank);
            if (!emBranco) {
                linhas.add(new Linha(numero, List.copyOf(celulas)));
            }
            celulas.clear();
        }

        private static char separador(String texto) {
            int fim = texto.indexOf('\n');
            String primeira = fim < 0 ? texto : texto.substring(0, fim);
            long pontoEVirgula = primeira.chars().filter(c -> c == ';').count();
            long virgula = primeira.chars().filter(c -> c == ',').count();
            long tab = primeira.chars().filter(c -> c == '\t').count();
            if (tab > pontoEVirgula && tab > virgula) {
                return '\t';
            }
            return pontoEVirgula >= virgula && pontoEVirgula > 0 ? ';' : ',';
        }
    }
}
