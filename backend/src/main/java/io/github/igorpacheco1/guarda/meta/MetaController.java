package io.github.igorpacheco1.guarda.meta;

import io.github.igorpacheco1.guarda.meta.dto.ArquivarMetaRequest;
import io.github.igorpacheco1.guarda.meta.dto.GuardadoResponse;
import io.github.igorpacheco1.guarda.meta.dto.MetaRequest;
import io.github.igorpacheco1.guarda.meta.dto.MetaResponse;
import io.github.igorpacheco1.guarda.meta.dto.MovimentoRequest;
import io.github.igorpacheco1.guarda.meta.dto.MovimentoResponse;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.support.ServletUriComponentsBuilder;

import java.net.URI;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/** Endpoints HTTP das metas de economia (#443, ADR-0047). As regras ficam no {@link MetaService}. */
@Tag(name = "Metas", description = "Metas de economia. Guardar não é gasto: nada aqui muda o saldo, as receitas nem as "
        + "despesas. O app só anota, não movimenta dinheiro.")
@RestController
@RequestMapping("/api/v1/metas")
@RequiredArgsConstructor
public class MetaController {

    private final MetaService service;

    @Operation(summary = "Lista as metas",
            description = "Da mais antiga para a mais nova, com as arquivadas no fim (`arquivada`). Cada uma traz quanto "
                    + "já foi guardado e, com prazo, quanto guardar por mês.")
    @ApiResponse(responseCode = "200", description = "As metas da pessoa.")
    @GetMapping
    public List<MetaResponse> listarMetas() {
        return service.listar();
    }

    @Operation(summary = "Quanto foi guardado num período",
            description = "O que entrou nas metas menos o que saiu, somando todas. Aparece no Mês à parte: não faz parte "
                    + "do saldo.")
    @ApiResponse(responseCode = "200", description = "O total do período.")
    @ApiResponse(responseCode = "400", description = "Data ausente, em formato inválido ou `de` depois de `ate`.")
    @GetMapping("/guardado")
    public GuardadoResponse guardadoNoPeriodo(
            @Parameter(description = "Primeiro dia do período.", example = "2027-01-01")
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate de,
            @Parameter(description = "Último dia do período.", example = "2027-01-31")
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate ate) {
        return service.guardadoNoPeriodo(de, ate);
    }

    @Operation(summary = "Busca uma meta pelo id")
    @ApiResponse(responseCode = "200", description = "A meta.")
    @ApiResponse(responseCode = "400", description = "Id em formato inválido.")
    @ApiResponse(responseCode = "404", description = "Meta não encontrada.")
    @GetMapping("/{id}")
    public MetaResponse buscarMeta(@PathVariable UUID id) {
        return service.buscar(id);
    }

    @Operation(summary = "Cria uma meta", description = "Só o nome e o valor são obrigatórios.")
    @ApiResponse(responseCode = "201", description = "Meta criada. O cabeçalho `Location` aponta para ela.")
    @ApiResponse(responseCode = "400", description = "Dados inválidos (lista `erros`), ou prazo num mês que já passou.")
    @PostMapping
    public ResponseEntity<MetaResponse> criarMeta(@Valid @RequestBody MetaRequest request) {
        MetaResponse criada = service.criar(request);
        URI location = ServletUriComponentsBuilder.fromCurrentRequest()
                .path("/{id}")
                .buildAndExpand(criada.id())
                .toUri();
        return ResponseEntity.created(location).body(criada);
    }

    @Operation(summary = "Edita uma meta",
            description = "Substitui todos os campos: sem `prazo`, a meta fica sem prazo. O que já foi guardado não muda.")
    @ApiResponse(responseCode = "200", description = "Meta editada.")
    @ApiResponse(responseCode = "400", description = "Dados inválidos (lista `erros`) ou id em formato inválido.")
    @ApiResponse(responseCode = "404", description = "Meta não encontrada.")
    @PutMapping("/{id}")
    public MetaResponse atualizarMeta(@PathVariable UUID id, @Valid @RequestBody MetaRequest request) {
        return service.atualizar(id, request);
    }

    @Operation(summary = "Arquiva uma meta, ou traz de volta",
            description = "A arquivada sai da lista das em uso, e os movimentos dela continuam.")
    @ApiResponse(responseCode = "200", description = "A meta, com a situação nova.")
    @ApiResponse(responseCode = "400", description = "Dados inválidos (lista `erros`) ou id em formato inválido.")
    @ApiResponse(responseCode = "404", description = "Meta não encontrada.")
    @PutMapping("/{id}/arquivada")
    public MetaResponse arquivarMeta(@PathVariable UUID id, @Valid @RequestBody ArquivarMetaRequest request) {
        return service.arquivar(id, request.arquivada());
    }

    @Operation(summary = "Exclui uma meta", description = "Apaga também os movimentos dela. Nenhum saldo muda.")
    @ApiResponse(responseCode = "204", description = "Meta excluída.")
    @ApiResponse(responseCode = "400", description = "Id em formato inválido.")
    @ApiResponse(responseCode = "404", description = "Meta não encontrada.")
    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void excluirMeta(@PathVariable UUID id) {
        service.excluir(id);
    }

    @Operation(summary = "Lista os movimentos de uma meta", description = "Do mais recente para o mais antigo.")
    @ApiResponse(responseCode = "200", description = "Cada vez que a pessoa guardou ou retirou.")
    @ApiResponse(responseCode = "400", description = "Id em formato inválido.")
    @ApiResponse(responseCode = "404", description = "Meta não encontrada.")
    @GetMapping("/{id}/movimentos")
    public List<MovimentoResponse> listarMovimentos(@PathVariable UUID id) {
        return service.listarMovimentos(id);
    }

    @Operation(summary = "Guarda ou retira dinheiro de uma meta",
            description = "Não cria lançamento e não muda nenhum saldo. Devolve a meta já atualizada. Reenviar o mesmo "
                    + "`id` com os mesmos dados não guarda duas vezes.")
    @ApiResponse(responseCode = "201", description = "Movimento gravado.")
    @ApiResponse(responseCode = "200", description = "Reenvio de um movimento que já estava gravado.")
    @ApiResponse(responseCode = "400", description = "Dados inválidos (lista `erros`), data no futuro ou retirada maior do "
            + "que o guardado.")
    @ApiResponse(responseCode = "404", description = "Meta não encontrada.")
    @ApiResponse(responseCode = "409", description = "Já existe um movimento com este id e outros dados.")
    @PostMapping("/{id}/movimentos")
    public ResponseEntity<MetaResponse> movimentarMeta(@PathVariable UUID id,
                                                       @Valid @RequestBody MovimentoRequest request) {
        ResultadoDoMovimento resultado = service.movimentar(id, request);
        return ResponseEntity.status(resultado.gravado() ? HttpStatus.CREATED : HttpStatus.OK)
                .body(resultado.meta());
    }

    @Operation(summary = "Desfaz um movimento")
    @ApiResponse(responseCode = "204", description = "Desfeito.")
    @ApiResponse(responseCode = "400", description = "Id em formato inválido.")
    @ApiResponse(responseCode = "404", description = "Meta não encontrada, ou sem um movimento com este id.")
    @ApiResponse(responseCode = "409", description = "O dinheiro já foi retirado: desfazer deixaria a meta abaixo de zero.")
    @DeleteMapping("/{id}/movimentos/{movimentoId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void desfazerMovimento(@PathVariable UUID id, @PathVariable UUID movimentoId) {
        service.desfazer(id, movimentoId);
    }
}
