package io.github.igorpacheco1.guarda.importacao;

import io.github.igorpacheco1.guarda.categoria.TipoCategoria;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/**
 * Um lançamento lido de um extrato (#273, ADR-0038), ainda sem categoria e sem dono: é o que a
 * prévia da importação (#275) mostra para a pessoa revisar.
 *
 * @param valor          sempre positivo, com 2 casas (como na {@code transacao})
 * @param tipo           vem do sinal no extrato: negativo é despesa, positivo é receita
 * @param descricao      o texto do banco, já sem espaços repetidos; pode ser {@code null}
 * @param identificacao  o que identifica o lançamento no banco, para reconhecer uma reimportação;
 *                       {@code null} quando o extrato não traz (fatura do cartão em CSV, por exemplo)
 */
public record LancamentoLido(
        LocalDate data,
        BigDecimal valor,
        TipoCategoria tipo,
        String descricao,
        Identificacao identificacao) {

    /** De onde veio o lançamento ({@code "ofx"}, {@code "nubank-conta"}...) e as partes que o identificam lá. */
    public record Identificacao(String origem, List<String> partes) {
    }

    /** O hash que vai para {@code transacao.id_externo} (V11), ou {@code null} sem identificação. */
    public String idExterno(UUID usuarioId) {
        if (identificacao == null) {
            return null;
        }
        return IdExterno.calcular(usuarioId, identificacao.origem(), identificacao.partes().toArray(String[]::new));
    }
}
