package io.github.igorpacheco1.guarda.importacao;

import io.github.igorpacheco1.guarda.categoria.TipoCategoria;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.DateTimeException;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Lê extratos OFX (#273, ADR-0038), nas versões 1.x (SGML, comum nos bancos brasileiros, com tags
 * sem fechamento) e 2.x (XML).
 *
 * <p>Código nosso, e de propósito pequeno: o arquivo é lido <b>como texto</b>, procurando só os
 * blocos de lançamento ({@code <STMTTRN>}) e os campos que importam. Não há parser XML, então não
 * existe o risco de XXE (um XML que manda o servidor ler arquivos ou endereços de fora).
 *
 * <p>Nada é gravado: o resultado é a lista para a prévia (#275).
 */
@Component
public class LeitorDeOfx {

    static final String ORIGEM = "ofx";

    /** Um bloco de lançamento: do {@code <STMTTRN>} até o fechamento ou até o próximo bloco. */
    private static final Pattern LANCAMENTO = Pattern.compile(
            "<STMTTRN>(.*?)(?=</STMTTRN>|<STMTTRN>|</BANKTRANLIST>|$)",
            Pattern.CASE_INSENSITIVE | Pattern.DOTALL);

    /** Uma data OFX: {@code AAAAMMDD}, e o resto (hora e fuso, como {@code [-3:BRT]}) é ignorado. */
    private static final Pattern DATA = Pattern.compile("^(\\d{4})(\\d{2})(\\d{2})");

    /** Um valor: sinal opcional, dígitos e até um separador decimal (ponto ou vírgula). */
    private static final Pattern VALOR = Pattern.compile("^[+-]?\\d+([.,]\\d+)?$");

    public ExtratoLido ler(byte[] arquivo) {
        String texto = decodificar(arquivo);
        if (!pareceOfx(texto)) {
            throw new ExtratoInvalidoException("Este arquivo não é um extrato OFX.");
        }
        String banco = campo(conta(texto), "BANKID");
        String numeroDaConta = campo(conta(texto), "ACCTID");

        List<LancamentoLido> lancamentos = new ArrayList<>();
        Matcher bloco = LANCAMENTO.matcher(texto);
        int numero = 0;
        while (bloco.find()) {
            numero++;
            LancamentoLido lido = lancamento(bloco.group(1), numero, banco, numeroDaConta);
            if (lido != null) {
                lancamentos.add(lido);
            }
        }
        if (lancamentos.isEmpty()) {
            throw new ExtratoInvalidoException("O extrato não tem lançamentos.");
        }
        return new ExtratoLido(banco == null ? "OFX" : "OFX do banco " + banco, List.copyOf(lancamentos));
    }

    /** Um lançamento, ou {@code null} para as linhas de valor zero (alguns bancos mandam saldos assim). */
    private static LancamentoLido lancamento(String bloco, int numero, String banco, String conta) {
        String textoDaData = campo(bloco, "DTPOSTED");
        String textoDoValor = campo(bloco, "TRNAMT");
        if (textoDaData == null) {
            throw new ExtratoInvalidoException("Lançamento " + numero + ": sem data.");
        }
        if (textoDoValor == null) {
            throw new ExtratoInvalidoException("Lançamento " + numero + ": sem valor.");
        }
        LocalDate data = data(textoDaData, numero);
        BigDecimal valor = valor(textoDoValor, numero);
        if (valor.signum() == 0) {
            return null;
        }
        String memo = campo(bloco, "MEMO");
        String descricao = Textos.descricao(memo != null ? memo : campo(bloco, "NAME"));
        String fitid = campo(bloco, "FITID");
        LancamentoLido.Identificacao identificacao = fitid == null ? null
                : new LancamentoLido.Identificacao(ORIGEM,
                        List.of(banco == null ? "sem-banco" : banco, conta == null ? "sem-conta" : conta, fitid));
        return new LancamentoLido(data, valor.abs(),
                valor.signum() < 0 ? TipoCategoria.DESPESA : TipoCategoria.RECEITA, descricao, identificacao);
    }

    private static LocalDate data(String texto, int numero) {
        Matcher partes = DATA.matcher(texto);
        if (partes.find()) {
            try {
                return LocalDate.of(Integer.parseInt(partes.group(1)), Integer.parseInt(partes.group(2)),
                        Integer.parseInt(partes.group(3)));
            } catch (DateTimeException e) {
                // cai na mensagem abaixo
            }
        }
        throw new ExtratoInvalidoException("Lançamento " + numero + ": data inválida (" + texto + ").");
    }

    private static BigDecimal valor(String texto, int numero) {
        String limpo = texto.replace(" ", "");
        if (!VALOR.matcher(limpo).matches()) {
            throw new ExtratoInvalidoException("Lançamento " + numero + ": valor inválido (" + texto + ").");
        }
        BigDecimal valor = new BigDecimal(limpo.replace(',', '.'));
        if (valor.stripTrailingZeros().scale() > 2) {
            throw new ExtratoInvalidoException("Lançamento " + numero + ": valor com mais de 2 casas (" + texto + ").");
        }
        return valor.setScale(2);
    }

    /** O bloco da conta ({@code <BANKACCTFROM>} ou, no cartão, {@code <CCACCTFROM>}); se não houver, o texto todo. */
    private static String conta(String texto) {
        Matcher bloco = Pattern.compile("<(BANKACCTFROM|CCACCTFROM)>(.*?)</\\1>", Pattern.CASE_INSENSITIVE | Pattern.DOTALL)
                .matcher(texto);
        return bloco.find() ? bloco.group(2) : texto;
    }

    /**
     * O valor de um campo: o texto depois de {@code <TAG>}, até o próximo {@code <} ou o fim da
     * linha. Serve para o SGML ({@code <MEMO>Padaria}) e para o XML ({@code <MEMO>Padaria</MEMO>}).
     */
    static String campo(String bloco, String nome) {
        Matcher valor = Pattern.compile("<" + nome + ">([^<\\r\\n]*)", Pattern.CASE_INSENSITIVE).matcher(bloco);
        if (!valor.find()) {
            return null;
        }
        String texto = entidades(valor.group(1)).strip();
        return texto.isEmpty() ? null : texto;
    }

    /** As poucas entidades que aparecem nos extratos. {@code &amp;} por último, para não criar outra. */
    private static String entidades(String texto) {
        return texto.replace("&lt;", "<").replace("&gt;", ">").replace("&quot;", "\"")
                .replace("&apos;", "'").replace("&amp;", "&");
    }

    /** OFX 1.x começa com {@code OFXHEADER:}; o 2.x é um XML. Os dois têm a tag {@code <OFX>}. */
    private static boolean pareceOfx(String texto) {
        String inicio = texto.stripLeading().toUpperCase(Locale.ROOT);
        return (inicio.startsWith("OFXHEADER:") || inicio.startsWith("<?XML")) && inicio.contains("<OFX>");
    }

    /**
     * O texto do arquivo. O cabeçalho do OFX 1.x diz a codificação ({@code CHARSET:1252}); sem
     * isso, vale a regra comum dos extratos (UTF-8 se for válido, senão Windows-1252).
     */
    static String decodificar(byte[] arquivo) {
        String cabecalho = new String(arquivo, 0, Math.min(arquivo.length, 400), StandardCharsets.US_ASCII)
                .toUpperCase(Locale.ROOT);
        if (cabecalho.contains("CHARSET:1252")) {
            return new String(arquivo, Textos.WINDOWS_1252);
        }
        return Textos.decodificar(arquivo);
    }
}
