package io.github.igorpacheco1.guarda.cartao.dto;

import io.github.igorpacheco1.guarda.cartao.CartaoLancamento;
import io.github.igorpacheco1.guarda.transacao.Transacao;
import io.github.igorpacheco1.guarda.transacao.dto.TransacaoResponse;
import io.github.igorpacheco1.guarda.transacao.dto.TransacaoResponse.CategoriaResumo;
import io.swagger.v3.oas.annotations.media.Schema;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import static io.swagger.v3.oas.annotations.media.Schema.RequiredMode.REQUIRED;

/** Uma compra no cartão com as parcelas dela (#404). */
public record CompraResponse(
        @Schema(requiredMode = REQUIRED, example = "9b1d4e2a-6c3f-4a8b-b7d5-1e2f3a4b5c6d") UUID id,
        @Schema(requiredMode = REQUIRED) UUID cartaoId,
        @Schema(requiredMode = REQUIRED, description = "A soma das parcelas que existem.", example = "100.00")
        BigDecimal valor,
        @Schema(requiredMode = REQUIRED, description = "O dia da compra.", example = "2026-12-29") LocalDate data,
        @Schema(requiredMode = REQUIRED, nullable = true, example = "Tênis") String descricao,
        @Schema(requiredMode = REQUIRED) CategoriaResumo categoria,
        @Schema(requiredMode = REQUIRED, description = "Em quantas vezes, de 1 a 24.", example = "3") int totalDeParcelas,
        @Schema(requiredMode = REQUIRED, description = "A fatura da primeira parcela, pelo mês do vencimento.",
                example = "2027-02") String fatura,
        @Schema(requiredMode = REQUIRED, description = "Da primeira para a última. Uma parcela excluída sozinha não vem.")
        List<ParcelaDaCompra> parcelas
) {

    /** Uma parcela, que é um lançamento normal do Mês. */
    public record ParcelaDaCompra(
            @Schema(requiredMode = REQUIRED, description = "O id do lançamento (`/transacoes/{id}`).") UUID lancamentoId,
            @Schema(requiredMode = REQUIRED, example = "2") int numero,
            @Schema(requiredMode = REQUIRED, example = "33.33") BigDecimal valor,
            @Schema(requiredMode = REQUIRED, example = "2027-01-29") LocalDate data,
            @Schema(requiredMode = REQUIRED, description = "O mês do vencimento.", example = "2027-03") String fatura
    ) {
    }

    /** @param linhas as parcelas da compra, em ordem; nunca vazia */
    public static CompraResponse de(List<CartaoLancamento> linhas) {
        CartaoLancamento base = linhas.getFirst();
        Transacao lancamento = base.getTransacao();
        // Quase sempre a base é a parcela 1. Se ela foi excluída sozinha, volta os meses até a compra.
        int mesesDesdeACompra = base.getParcela() - 1;
        return new CompraResponse(
                base.getCompraId(),
                base.getCartaoId(),
                linhas.stream().map(linha -> linha.getTransacao().getValor())
                        .reduce(BigDecimal.ZERO, BigDecimal::add).setScale(2, RoundingMode.UNNECESSARY),
                lancamento.getData().minusMonths(mesesDesdeACompra),
                lancamento.getDescricao(),
                TransacaoResponse.de(lancamento).categoria(),
                base.getTotalParcelas(),
                base.fatura().minusMonths(mesesDesdeACompra).toString(),
                linhas.stream().map(linha -> new ParcelaDaCompra(linha.getTransacao().getId(), linha.getParcela(),
                        linha.getTransacao().getValor(), linha.getTransacao().getData(), linha.fatura().toString()))
                        .toList());
    }
}
