package io.github.igorpacheco1.guarda.cartao;

import io.github.igorpacheco1.guarda.cartao.dto.ArquivarCartaoRequest;
import io.github.igorpacheco1.guarda.cartao.dto.CartaoRequest;
import io.github.igorpacheco1.guarda.cartao.dto.CartaoResponse;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.support.ServletUriComponentsBuilder;

import java.net.URI;
import java.util.List;
import java.util.UUID;

/** Endpoints HTTP dos cartões de crédito (#403, ADR-0045). As regras ficam no {@link CartaoService}. */
@Tag(name = "Cartões", description = "Cartões de crédito: só apelido, cor, dias e limite. O número, a validade e o "
        + "código do cartão não são pedidos nem guardados.")
@RestController
@RequestMapping("/api/v1/cartoes")
@RequiredArgsConstructor
public class CartaoController {

    private final CartaoService service;

    @Operation(summary = "Lista os cartões",
            description = "Em ordem alfabética, com os arquivados no fim (`arquivado`). Cada um traz a fatura a pagar, a "
                    + "aberta e o limite usado.")
    @ApiResponse(responseCode = "200", description = "Os cartões da pessoa.")
    @GetMapping
    public List<CartaoResponse> listar() {
        return service.listar();
    }

    @Operation(summary = "Busca um cartão pelo id")
    @ApiResponse(responseCode = "200", description = "O cartão.")
    @ApiResponse(responseCode = "400", description = "Id em formato inválido.")
    @ApiResponse(responseCode = "404", description = "Cartão não encontrado.")
    @GetMapping("/{id}")
    public CartaoResponse buscar(@PathVariable UUID id) {
        return service.buscar(id);
    }

    @Operation(summary = "Cadastra um cartão",
            description = "O apelido recusa um número de cartão (13 dígitos ou mais): o Guardá não guarda esse dado.")
    @ApiResponse(responseCode = "201", description = "Cartão cadastrado. O cabeçalho `Location` aponta para ele.")
    @ApiResponse(responseCode = "400", description = "Dados inválidos (lista `erros`).")
    @PostMapping
    public ResponseEntity<CartaoResponse> criar(@Valid @RequestBody CartaoRequest request) {
        CartaoResponse criado = service.criar(request);
        URI location = ServletUriComponentsBuilder.fromCurrentRequest()
                .path("/{id}")
                .buildAndExpand(criado.id())
                .toUri();
        return ResponseEntity.created(location).body(criado);
    }

    @Operation(summary = "Edita um cartão",
            description = "Substitui todos os campos. Os dias novos só valem para as compras novas: as que já estão "
                    + "numa fatura continuam nela.")
    @ApiResponse(responseCode = "200", description = "Cartão editado.")
    @ApiResponse(responseCode = "400", description = "Dados inválidos (lista `erros`) ou id em formato inválido.")
    @ApiResponse(responseCode = "404", description = "Cartão não encontrado.")
    @PutMapping("/{id}")
    public CartaoResponse atualizar(@PathVariable UUID id, @Valid @RequestBody CartaoRequest request) {
        return service.atualizar(id, request);
    }

    @Operation(summary = "Arquiva um cartão, ou traz de volta",
            description = "O arquivado some das escolhas ao lançar, e as compras dele continuam no histórico.")
    @ApiResponse(responseCode = "200", description = "O cartão, com a situação nova.")
    @ApiResponse(responseCode = "400", description = "Dados inválidos (lista `erros`) ou id em formato inválido.")
    @ApiResponse(responseCode = "404", description = "Cartão não encontrado.")
    @PutMapping("/{id}/arquivado")
    public CartaoResponse arquivar(@PathVariable UUID id, @Valid @RequestBody ArquivarCartaoRequest request) {
        return service.arquivar(id, request.arquivado());
    }

    @Operation(summary = "Exclui um cartão sem compras")
    @ApiResponse(responseCode = "204", description = "Cartão excluído.")
    @ApiResponse(responseCode = "400", description = "Id em formato inválido.")
    @ApiResponse(responseCode = "404", description = "Cartão não encontrado.")
    @ApiResponse(responseCode = "409", description = "O cartão tem compras: só pode ser arquivado.")
    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void excluir(@PathVariable UUID id) {
        service.excluir(id);
    }
}
