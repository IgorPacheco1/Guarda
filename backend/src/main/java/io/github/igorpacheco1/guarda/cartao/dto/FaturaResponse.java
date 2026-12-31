package io.github.igorpacheco1.guarda.cartao.dto;

import io.github.igorpacheco1.guarda.cartao.CartaoLancamento;
import io.github.igorpacheco1.guarda.cartao.SituacaoDaFatura;
import io.github.igorpacheco1.guarda.transacao.dto.TransacaoResponse;
import io.github.igorpacheco1.guarda.transacao.dto.TransacaoResponse.CategoriaResumo;
import io.swagger.v3.oas.annotations.media.Schema;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import static io.swagger.v3.oas.annotations.media.Schema.RequiredMode.REQUIRED;

/** Uma fatura com as compras (#405). */
public record FaturaResponse(
        @Schema(requiredMode = REQUIRED) UUID cartaoId,
        @Schema(requiredMode = REQUIRED, description = "O mês do vencimento.", example = "2027-01") String mes,
        @Schema(requiredMode = REQUIRED, example = "2026-12-28") LocalDate fechamento,
        @Schema(requiredMode = REQUIRED, example = "2027-01-05") LocalDate vencimento,
        @Schema(requiredMode = REQUIRED, description = "A soma das `compras`: despesas menos estornos. Negativo é "
                + "crédito.", example = "570.20") BigDecimal total,
        @Schema(requiredMode = REQUIRED, example = "PAGA") SituacaoDaFatura situacao,
        @Schema(requiredMode = REQUIRED, nullable = true, description = "O dia do pagamento; null se não foi paga.",
                example = "2027-01-05") LocalDate pagaEm,
        @Schema(requiredMode = REQUIRED, nullable = true, description = "O total quando foi marcada como paga; null se "
                + "não foi.", example = "570.20") BigDecimal totalPago,
        @Schema(requiredMode = REQUIRED, description = "true: está paga, e o total mudou depois disso.",
                example = "false") boolean mudouDepoisDePaga,
        @Schema(requiredMode = REQUIRED, description = "Da mais recente para a mais antiga.") List<CompraDaFatura> compras
) {

    /** Uma parcela (ou compra à vista, ou estorno) que está na fatura. */
    public record CompraDaFatura(
            @Schema(requiredMode = REQUIRED, description = "O id do lançamento (`/transacoes/{id}`).") UUID lancamentoId,
            @Schema(requiredMode = REQUIRED, description = "O id da compra (`/cartoes/compras/{compraId}`).") UUID compraId,
            @Schema(requiredMode = REQUIRED, nullable = true, example = "Mochila") String descricao,
            @Schema(requiredMode = REQUIRED, description = "Sempre positivo. Categoria de RECEITA é estorno.",
                    example = "133.30") BigDecimal valor,
            @Schema(requiredMode = REQUIRED, example = "2026-12-06") LocalDate data,
            @Schema(requiredMode = REQUIRED, example = "1") int parcela,
            @Schema(requiredMode = REQUIRED, example = "3") int totalDeParcelas,
            @Schema(requiredMode = REQUIRED) CategoriaResumo categoria
    ) {

        public static CompraDaFatura de(CartaoLancamento linha) {
            TransacaoResponse lancamento = TransacaoResponse.de(linha.getTransacao());
            return new CompraDaFatura(lancamento.id(), linha.getCompraId(), lancamento.descricao(), lancamento.valor(),
                    lancamento.data(), linha.getParcela(), linha.getTotalParcelas(), lancamento.categoria());
        }
    }
}
