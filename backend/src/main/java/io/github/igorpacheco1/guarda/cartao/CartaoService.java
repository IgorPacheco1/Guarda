package io.github.igorpacheco1.guarda.cartao;

import io.github.igorpacheco1.guarda.cartao.dto.CartaoRequest;
import io.github.igorpacheco1.guarda.cartao.dto.CartaoResponse;
import io.github.igorpacheco1.guarda.shared.CampoInvalidoException;
import io.github.igorpacheco1.guarda.usuario.UsuarioAtual;
import lombok.RequiredArgsConstructor;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/**
 * Regras dos cartões de crédito (#403, ADR-0045).
 *
 * <ul>
 *   <li>O apelido não pode ter um número de cartão: o Guardá não guarda esse dado, nem por engano.</li>
 *   <li>Mudar os dias não mexe nas compras já lançadas: a fatura de cada uma está gravada.</li>
 *   <li>Cartão com compras não é excluído, só arquivado.</li>
 * </ul>
 */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class CartaoService {

    /** Um número de cartão tem de 13 a 19 dígitos. O banco confere o mesmo (V15). */
    static final int DIGITOS_DE_UM_NUMERO_DE_CARTAO = 13;

    /** Nome definido na V15. Aparece na mensagem de erro do PostgreSQL. */
    private static final String FK_LANCAMENTO_CARTAO = "fk_cartao_lancamento_cartao";

    private final CartaoRepository cartoes;
    private final FaturaService faturas;
    private final UsuarioAtual usuarioAtual;

    /** Todos, com os arquivados no fim: a tela precisa deles para mostrar as compras antigas. */
    public List<CartaoResponse> listar() {
        UUID usuarioId = usuarioAtual.id();
        Set<UUID> comCompras = new HashSet<>(cartoes.findIdsComCompras(usuarioId));
        List<Cartao> daPessoa = cartoes.findDaPessoa(usuarioId);
        Map<UUID, FaturasDoCartao> resumos = faturas.resumir(daPessoa);
        return daPessoa.stream()
                .map(cartao -> CartaoResponse.de(cartao, comCompras.contains(cartao.getId()), resumos.get(cartao.getId())))
                .toList();
    }

    public CartaoResponse buscar(UUID id) {
        return resposta(buscarEntidade(id));
    }

    @Transactional
    public CartaoResponse criar(CartaoRequest request) {
        Cartao cartao = new Cartao(usuarioAtual.id(), apelidoSemNumero(request), request.cor(),
                request.diaFechamento(), request.diaVencimento(), request.limite(), request.nasProximasContas());
        Cartao salvo = cartoes.save(cartao);
        return CartaoResponse.de(salvo, false, faturas.resumir(salvo));
    }

    @Transactional
    public CartaoResponse atualizar(UUID id, CartaoRequest request) {
        Cartao cartao = buscarEntidade(id);
        cartao.atualizar(apelidoSemNumero(request), request.cor(), request.diaFechamento(),
                request.diaVencimento(), request.limite(), request.nasProximasContas());
        return resposta(cartao);
    }

    /** Arquivar o que já está arquivado (ou o contrário) não é erro: o resultado é o pedido. */
    @Transactional
    public CartaoResponse arquivar(UUID id, boolean arquivado) {
        Cartao cartao = buscarEntidade(id);
        cartao.arquivar(arquivado);
        return resposta(cartao);
    }

    @Transactional
    public void excluir(UUID id) {
        Cartao cartao = buscarEntidade(id);
        if (cartoes.temCompras(id, usuarioAtual.id())) {
            throw new CartaoComComprasException();
        }
        try {
            cartoes.delete(cartao);
            // flush: executa o DELETE agora, para o erro do banco (se houver) aparecer aqui dentro.
            cartoes.flush();
        } catch (DataIntegrityViolationException e) {
            // Uma compra entrou entre a verificação acima e o DELETE: a FK barrou.
            String mensagem = e.getMostSpecificCause().getMessage();
            if (mensagem != null && mensagem.contains(FK_LANCAMENTO_CARTAO)) {
                throw new CartaoComComprasException();
            }
            throw e;
        }
    }

    private Cartao buscarEntidade(UUID id) {
        // De outra pessoa dá 404, igual a um id que não existe.
        return cartoes.findByIdAndUsuarioId(id, usuarioAtual.id()).orElseThrow(CartaoNaoEncontradoException::new);
    }

    private CartaoResponse resposta(Cartao cartao) {
        return CartaoResponse.de(cartao, cartoes.temCompras(cartao.getId(), usuarioAtual.id()),
                faturas.resumir(cartao));
    }

    /** Conta os dígitos em qualquer posição: espaço, ponto e traço no meio não escondem o número. */
    private static String apelidoSemNumero(CartaoRequest request) {
        String apelido = request.apelido().strip();
        if (apelido.codePoints().filter(Character::isDigit).count() >= DIGITOS_DE_UM_NUMERO_DE_CARTAO) {
            throw new CampoInvalidoException("apelido", "Isso parece o número do cartão. Por segurança, o Guardá não "
                    + "guarda esse número: use só um apelido.");
        }
        return apelido;
    }
}
