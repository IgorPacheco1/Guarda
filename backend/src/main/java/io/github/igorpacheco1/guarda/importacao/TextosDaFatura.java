package io.github.igorpacheco1.guarda.importacao;

import java.util.Arrays;
import java.util.List;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** O que a descrição do banco conta sobre o cartão (#410): a parcela e o pagamento da fatura. */
final class TextosDaFatura {

    private TextosDaFatura() {
    }

    /**
     * "Parcela 2/10", "PARC 02/10", "Parc.2 de 10". Só com a palavra na frente: um "02/10" sozinho também
     * pode ser uma data. A descrição já vem sem espaços repetidos ({@link Textos#descricao}).
     */
    private static final Pattern PARCELA =
            Pattern.compile("\\bparc(?:ela)?\\.? ?(\\d{1,2}) ?(?:/|de) ?(\\d{1,2})\\b", Pattern.CASE_INSENSITIVE);

    /** O máximo do cartão no Guardá (ADR-0045). */
    private static final int MAXIMO_DE_PARCELAS = 24;

    private static final Set<String> PALAVRAS_DE_PAGAMENTO =
            Set.of("pagamento", "pagto", "pgto", "pag", "pgt", "pagt");

    /** Sem "pag": "PAG*Loja" é uma compra pela maquininha, e o crédito dela é um estorno. */
    private static final Set<String> PAGAMENTO_NA_FATURA = Set.of("pagamento", "pagto", "pgto");

    private static final Set<String> PALAVRAS_DE_DEVOLUCAO =
            Set.of("estorno", "devolucao", "cancelamento", "cancelada", "cancelado", "reembolso");

    /** O que pode acompanhar "pagamento de fatura" sem mudar o sentido. Sobrou outra palavra (a loja), não é. */
    private static final Set<String> EM_VOLTA_DA_FATURA = Set.of(
            "de", "da", "do", "a", "o", "em", "no", "na", "fatura", "fat", "cartao", "cartoes", "credito", "cred",
            "debito", "deb", "automatico", "autom", "aut", "conta", "efetuado", "efetuada", "realizado", "pix",
            "boleto", "final", "pagamentos", "visa", "mastercard", "master", "elo", "amex", "nubank", "nu", "inter", "itau", "itaucard",
            "bradesco", "bradescard", "santander", "caixa", "bb", "ourocard", "banco", "brasil", "picpay", "btg",
            "sicredi", "sicoob", "neon", "will", "xp");

    /** Qual parcela e de quantas; {@code descricao} é a do banco sem esse pedaço (o app mostra a parcela à parte). */
    record Parcela(int numero, int total, String descricao) {
    }

    /** A parcela escrita na descrição; 1 de 1 (à vista) se não há nenhuma ou se ela não faz sentido. */
    static Parcela parcela(String descricao) {
        if (descricao == null) {
            return new Parcela(1, 1, null);
        }
        Matcher achada = PARCELA.matcher(descricao);
        if (achada.find()) {
            int numero = Integer.parseInt(achada.group(1));
            int total = Integer.parseInt(achada.group(2));
            if (total >= 2 && total <= MAXIMO_DE_PARCELAS && numero >= 1 && numero <= total) {
                return new Parcela(numero, total, semSobras(
                        descricao.substring(0, achada.start()) + " " + descricao.substring(achada.end())));
            }
        }
        return new Parcela(1, 1, descricao);
    }

    /** "Mochila - " vira "Mochila"; sem mais nada, {@code null}. */
    private static String semSobras(String texto) {
        int fim = texto.length();
        while (fim > 0 && " -–·*(,".indexOf(texto.charAt(fim - 1)) >= 0) {
            fim--;
        }
        return Textos.descricao(texto.substring(0, fim));
    }

    /**
     * No extrato da <b>conta</b>: "Pagamento de fatura", "PAGTO FATURA CARTAO", "DEB AUT CARTAO CREDITO".
     * "Pagamento fatura Vivo" não é: sobra o nome de outra empresa.
     */
    static boolean pagaAFatura(String descricao) {
        List<String> palavras = palavras(descricao);
        boolean fatura = palavras.contains("fatura") || palavras.contains("fat");
        boolean cartaoDeCredito = palavras.contains("cartao")
                && (palavras.contains("credito") || palavras.contains("cred"));
        boolean paga = palavras.stream().anyMatch(PALAVRAS_DE_PAGAMENTO::contains)
                || palavras.contains("debito") || palavras.contains("deb");
        return (fatura || (cartaoDeCredito && paga)) && palavras.stream()
                .allMatch(p -> EM_VOLTA_DA_FATURA.contains(p) || PALAVRAS_DE_PAGAMENTO.contains(p));
    }

    /** Na própria <b>fatura</b>, um crédito que é o pagamento da anterior ("Pagamento recebido"), e não um estorno. */
    static boolean pagamentoRecebido(String descricao) {
        List<String> palavras = palavras(descricao);
        return palavras.stream().anyMatch(PAGAMENTO_NA_FATURA::contains)
                && palavras.stream().noneMatch(PALAVRAS_DE_DEVOLUCAO::contains);
    }

    private static List<String> palavras(String descricao) {
        String chave = Textos.chave(descricao);
        return chave == null ? List.of() : Arrays.asList(chave.split(" "));
    }
}
