package io.github.igorpacheco1.guarda.exportacao;

import io.github.igorpacheco1.guarda.shared.Brasilia;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.io.IOException;
import java.time.Clock;
import java.time.LocalDate;

/**
 * Exportar os dados da pessoa logada (ADR-0036, #268), junto do resto da conta em {@code /api/v1/eu}.
 *
 * <p>Escreve o arquivo direto na resposta ({@link HttpServletResponse}), em vez de devolver um
 * objeto: assim o {@code .zip} sai enquanto é montado, sem ficar inteiro na memória.
 */
@Tag(name = "Seus dados", description = "Levar os dados para fora do app.")
@RestController
@RequestMapping("/api/v1/eu/exportacao")
@RequiredArgsConstructor
public class ExportacaoController {

    static final String TIPO_ZIP = "application/zip";

    private final ExportacaoService service;
    private final Clock clock;

    @Operation(summary = "Exportar todos os dados",
            description = "Um .zip com transacoes.csv, categorias.csv, cartoes.csv, faturas_pagas.csv e LEIAME.txt, no "
                    + "padrão brasileiro "
                    + "(UTF-8 com BOM, separador ';', vírgula decimal). Gerado na hora e não guardado no servidor.")
    @ApiResponse(responseCode = "200", description = "O arquivo .zip.",
            content = @Content(mediaType = TIPO_ZIP, schema = @Schema(type = "string", format = "binary")))
    @ApiResponse(responseCode = "401", description = "Sem login (ou sessão expirada).")
    @GetMapping
    public void exportar(HttpServletResponse resposta) throws IOException {
        LocalDate hoje = Brasilia.hoje(clock);
        resposta.setContentType(TIPO_ZIP);
        resposta.setHeader(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment()
                .filename("guarda-dados-" + hoje + ".zip")
                .build()
                .toString());
        service.exportar(resposta.getOutputStream());
        resposta.flushBuffer();
    }
}
