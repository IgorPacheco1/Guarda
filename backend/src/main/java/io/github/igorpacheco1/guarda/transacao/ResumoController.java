package io.github.igorpacheco1.guarda.transacao;

import io.github.igorpacheco1.guarda.transacao.dto.ResumoDiarioResponse;
import io.github.igorpacheco1.guarda.transacao.dto.ResumoMensalResponse;
import io.github.igorpacheco1.guarda.transacao.dto.ResumoResponse;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;

/**
 * Resumo por categoria de um período: {@code GET /api/v1/resumo?de=2026-11-01&ate=2026-11-30}
 * (#95). As datas seguem a mesma regra do saldo: as duas obrigatórias, porque quem sabe qual mês
 * o usuário está vendo é o app.
 *
 * <p>{@code GET /api/v1/resumo/diario} (#189) dá o gasto de cada dia do período, para o gráfico do
 * Mês. {@code GET /api/v1/resumo/mensal} (#398) dá os totais de cada mês, para a Visão geral.
 */
@Tag(name = "Resumo", description = "Totais por categoria, por dia e por mês de um período.")
@RestController
@RequestMapping("/api/v1/resumo")
@RequiredArgsConstructor
public class ResumoController {

    private final TransacaoService service;

    @Operation(summary = "Resume o período por categoria",
            description = "Para cada categoria com lançamento no período (dias das pontas incluídos): "
                    + "total, quantidade de lançamentos e percentual sobre o total do seu tipo. "
                    + "Receitas e despesas vêm separadas, cada uma da categoria que mais somou para a "
                    + "que menos somou.")
    @ApiResponse(responseCode = "200", description = "Resumo do período.")
    @ApiResponse(responseCode = "400", description = "Data ausente, em formato inválido ou `de` depois de `ate`.")
    @GetMapping
    public ResumoResponse resumir(
            @Parameter(description = "Primeiro dia do período.", example = "2026-11-01")
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate de,
            @Parameter(description = "Último dia do período.", example = "2026-11-30")
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate ate) {
        return service.resumir(de, ate);
    }

    @Operation(summary = "Gasto por dia do período",
            description = "Total de despesas de cada dia do período (dias das pontas incluídos), em ordem, "
                    + "com zero nos dias sem gasto. O período tem no máximo 31 dias. A média diária "
                    + "fica com o app, que sabe que dia é hoje para quem está usando.")
    @ApiResponse(responseCode = "200", description = "Gasto de cada dia do período.")
    @ApiResponse(responseCode = "400", description = "Data ausente, em formato inválido, `de` depois de `ate` "
            + "ou período com mais de 31 dias.")
    @GetMapping("/diario")
    public ResumoDiarioResponse resumirPorDia(
            @Parameter(description = "Primeiro dia do período.", example = "2026-11-01")
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate de,
            @Parameter(description = "Último dia do período.", example = "2026-11-30")
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate ate) {
        return service.resumirPorDia(de, ate);
    }

    @Operation(summary = "Totais de cada mês do período",
            description = "Receitas, despesas e saldo de cada mês do período (dias das pontas incluídos), em "
                    + "ordem, com zero nos meses sem lançamento. Se o período começa ou termina no meio de um "
                    + "mês, esse mês soma só os dias pedidos. O período tem no máximo 120 meses. Sem `de`, "
                    + "começa no mês do primeiro lançamento da pessoa, ou só os últimos 120 meses, se "
                    + "houver mais que isso.")
    @ApiResponse(responseCode = "200", description = "Totais de cada mês do período.")
    @ApiResponse(responseCode = "400", description = "`ate` ausente, data em formato inválido, `de` depois de "
            + "`ate` ou período com mais de 120 meses.")
    @GetMapping("/mensal")
    public ResumoMensalResponse resumirPorMes(
            @Parameter(description = "Primeiro dia do período. Sem ele, começa no primeiro lançamento.",
                    example = "2026-07-01")
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate de,
            @Parameter(description = "Último dia do período.", example = "2026-12-31")
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate ate) {
        return service.resumirPorMes(de, ate);
    }
}
