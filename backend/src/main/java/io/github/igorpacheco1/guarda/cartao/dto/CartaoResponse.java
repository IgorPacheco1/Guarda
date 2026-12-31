package io.github.igorpacheco1.guarda.cartao.dto;

import io.github.igorpacheco1.guarda.cartao.Cartao;
import io.github.igorpacheco1.guarda.cartao.FaturasDoCartao;
import io.swagger.v3.oas.annotations.media.Schema;

import java.math.BigDecimal;
import java.util.UUID;

import static io.swagger.v3.oas.annotations.media.Schema.RequiredMode.REQUIRED;

/** O que a API devolve sobre um cartão (#403), com o resumo das faturas dele (#405). */
public record CartaoResponse(
        @Schema(requiredMode = REQUIRED, example = "9b1d4e2a-6c3f-4a8b-b7d5-1e2f3a4b5c6d") UUID id,
        @Schema(requiredMode = REQUIRED, example = "Roxinho") String apelido,
        @Schema(requiredMode = REQUIRED, description = "Uma das 12 cores do app.", example = "roxo") String cor,
        @Schema(requiredMode = REQUIRED, example = "28") int diaFechamento,
        @Schema(requiredMode = REQUIRED, example = "5") int diaVencimento,
        @Schema(requiredMode = REQUIRED, nullable = true, description = "O limite; null quando não informado.",
                example = "3000.00") BigDecimal limite,
        @Schema(requiredMode = REQUIRED, description = "Se a fatura aparece junto das próximas contas do Mês.",
                example = "true") boolean nasProximasContas,
        @Schema(requiredMode = REQUIRED, description = "true: não aparece mais para escolher ao lançar.",
                example = "false") boolean arquivado,
        @Schema(requiredMode = REQUIRED, description = "true: tem compras, então só pode ser arquivado, e não "
                + "excluído.", example = "false") boolean temCompras,
        @Schema(requiredMode = REQUIRED, description = "Tudo que ainda não foi pago, com as parcelas futuras. Vem mesmo "
                + "sem `limite`.", example = "1574.50") BigDecimal limiteUsado,
        @Schema(requiredMode = REQUIRED, nullable = true, description = "A fatura fechada mais antiga que ainda não foi "
                + "paga; null se não há.") ResumoDaFatura faturaAPagar,
        @Schema(requiredMode = REQUIRED, description = "A que recebe as compras de hoje, com o total até agora.")
        ResumoDaFatura faturaAberta
) {

    public static CartaoResponse de(Cartao cartao, boolean temCompras, FaturasDoCartao faturas) {
        return new CartaoResponse(cartao.getId(), cartao.getApelido(), cartao.getCor(), cartao.getDiaFechamento(),
                cartao.getDiaVencimento(), cartao.getLimite(), cartao.isNasProximasContas(), cartao.isArquivado(),
                temCompras, faturas.limiteUsado(), faturas.aPagar(), faturas.aberta());
    }
}
