package io.github.igorpacheco1.guarda.offline.dto;

import io.github.igorpacheco1.guarda.cartao.dto.CartaoResponse;
import io.github.igorpacheco1.guarda.cartao.dto.FaturaResponse;
import io.github.igorpacheco1.guarda.categoria.dto.CategoriaResponse;
import io.github.igorpacheco1.guarda.conta.dto.ContaResponse;
import io.github.igorpacheco1.guarda.conta.dto.VencimentoResponse;
import io.github.igorpacheco1.guarda.transacao.dto.TransacaoResponse;
import io.swagger.v3.oas.annotations.media.Schema;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

import static io.swagger.v3.oas.annotations.media.Schema.RequiredMode.REQUIRED;

/**
 * A cópia dos dados para o app usar sem internet (#333, ADR-0041). Reaproveita as respostas das
 * outras rotas: o app monta o Mês, a Busca e as Contas com os mesmos campos de sempre.
 */
public record CopiaOfflineResponse(
        @Schema(requiredMode = REQUIRED, description = "Quando a cópia foi montada (UTC).",
                example = "2026-12-10T16:50:00Z") Instant geradaEm,
        @Schema(requiredMode = REQUIRED, description = "Primeiro dia coberto (lançamentos e vencimentos).",
                example = "2026-01-01") LocalDate de,
        @Schema(requiredMode = REQUIRED, description = "Último dia dos lançamentos: o fim do mês atual.",
                example = "2026-12-31") LocalDate ate,
        @Schema(requiredMode = REQUIRED, description = "Último dia dos vencimentos: o fim do 3º mês à frente.",
                example = "2027-03-31") LocalDate vencimentosAte,
        @Schema(requiredMode = REQUIRED, description = "Lançamentos do período, do mais antigo ao mais recente.")
        List<TransacaoResponse> transacoes,
        @Schema(requiredMode = REQUIRED, description = "As categorias que a pessoa enxerga.")
        List<CategoriaResponse> categorias,
        @Schema(requiredMode = REQUIRED, description = "Todas as contas da pessoa.")
        List<ContaResponse> contas,
        @Schema(requiredMode = REQUIRED, description = "Vencimentos de `de` até `vencimentosAte`, mais as "
                + "atrasadas de até 1 ano, como em `/api/v1/contas/vencimentos`.")
        List<VencimentoResponse> vencimentos,
        @Schema(requiredMode = REQUIRED, description = "Todos os cartões da pessoa, como em `/api/v1/cartoes`.")
        List<CartaoResponse> cartoes,
        @Schema(requiredMode = REQUIRED, description = "As faturas com compras que vencem do mês de `de` ao de "
                + "`vencimentosAte`. Um mês sem compras não vem.")
        List<FaturaResponse> faturas
) {
}
