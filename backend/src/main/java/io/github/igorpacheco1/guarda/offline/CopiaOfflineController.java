package io.github.igorpacheco1.guarda.offline;

import io.github.igorpacheco1.guarda.offline.dto.CopiaOfflineResponse;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * A cópia dos dados para o app usar sem internet (#333, ADR-0041), junto do resto da conta em
 * {@code /api/v1/eu}. Como toda resposta da API, sai com {@code Cache-Control: no-store}
 * ({@code CabecalhosDeSegurancaFilter}): nada fica no cache do navegador nem no caminho; o app guarda
 * a cópia criptografada.
 */
@Tag(name = "Seus dados", description = "Levar os dados para fora do app.")
@RestController
@RequestMapping("/api/v1/eu/copia-offline")
@RequiredArgsConstructor
public class CopiaOfflineController {

    private final CopiaOfflineService service;

    @Operation(summary = "Cópia para usar sem internet",
            description = "Os lançamentos dos últimos 12 meses, as categorias, as contas, os cartões, e os "
                    + "vencimentos e as faturas até 3 meses à frente, de uma vez. Limitada a 30 por hora por pessoa.")
    @ApiResponse(responseCode = "200", description = "A cópia.")
    @ApiResponse(responseCode = "401", description = "Sem login (ou sessão expirada).")
    @ApiResponse(responseCode = "429", description = "Pedida muitas vezes em pouco tempo (com Retry-After).")
    @GetMapping
    public CopiaOfflineResponse copia() {
        return service.montar();
    }
}
