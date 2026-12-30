package io.github.igorpacheco1.guarda.conta.dto;

import io.github.igorpacheco1.guarda.categoria.Categoria;
import io.github.igorpacheco1.guarda.conta.CalendarioDeVencimentos;
import io.github.igorpacheco1.guarda.conta.Conta;
import io.github.igorpacheco1.guarda.conta.Repeticao;
import io.github.igorpacheco1.guarda.transacao.dto.TransacaoResponse.CategoriaResumo;
import io.swagger.v3.oas.annotations.media.Schema;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

import static io.swagger.v3.oas.annotations.media.Schema.RequiredMode.REQUIRED;

/**
 * O que a API devolve sobre uma conta (#302). Traz a categoria resumida, como o lançamento, para a
 * lista mostrar ícone, cor e tipo sem outra chamada.
 */
public record ContaResponse(
        @Schema(requiredMode = REQUIRED, example = "9b1d4e2a-6c3f-4a8b-b7d5-1e2f3a4b5c6d") UUID id,
        @Schema(requiredMode = REQUIRED, example = "Financiamento do carro") String descricao,
        @Schema(requiredMode = REQUIRED, description = "O valor previsto.", example = "310.00") BigDecimal valor,
        @Schema(requiredMode = REQUIRED, example = "2026-10-20") LocalDate primeiroVencimento,
        @Schema(requiredMode = REQUIRED, example = "PARCELADA") Repeticao repeticao,
        @Schema(requiredMode = REQUIRED, nullable = true, description = "Só na PARCELADA; senão, null.",
                example = "10") Integer parcelas,
        @Schema(requiredMode = REQUIRED, nullable = true,
                description = "Só na MENSAL com data para acabar: por quantos meses; senão, null.",
                example = "12") Integer meses,
        @Schema(requiredMode = REQUIRED, nullable = true,
                description = "Só na conta que tem fim (PARCELADA, ou MENSAL com `meses`): o último vencimento; "
                        + "senão, null.",
                example = "2027-07-20") LocalDate ultimoVencimento,
        @Schema(requiredMode = REQUIRED) CategoriaResumo categoria
) {

    public static ContaResponse de(Conta conta) {
        Categoria categoria = conta.getCategoria();
        Integer total = conta.totalDeVencimentos();
        LocalDate ultimo = total == null ? null : CalendarioDeVencimentos.ultimo(conta.getPrimeiroVencimento(), total);
        return new ContaResponse(conta.getId(), conta.getDescricao(), conta.getValor(),
                conta.getPrimeiroVencimento(), conta.getRepeticao(), conta.getParcelas(), conta.getMeses(), ultimo,
                new CategoriaResumo(categoria.getId(), categoria.getNome(), categoria.getTipo(),
                        categoria.getIcone(), categoria.getCor()));
    }
}
