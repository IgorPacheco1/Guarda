package io.github.igorpacheco1.guarda.cartao;

import io.github.igorpacheco1.guarda.cartao.dto.CartaoRequest;
import io.github.igorpacheco1.guarda.cartao.dto.CartaoResponse;
import io.github.igorpacheco1.guarda.cartao.dto.ResumoDaFatura;
import io.github.igorpacheco1.guarda.shared.CampoInvalidoException;
import io.github.igorpacheco1.guarda.shared.ErroDeCampo;
import io.github.igorpacheco1.guarda.usuario.UsuarioAtual;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.test.util.ReflectionTestUtils;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** As regras do {@link CartaoService} (#403), sem Spring e sem banco. */
@ExtendWith(MockitoExtension.class)
class CartaoServiceTests {

    private static final ResumoDaFatura ABERTA = new ResumoDaFatura("2027-02", LocalDate.of(2027, 1, 28),
            LocalDate.of(2027, 2, 5), BigDecimal.ZERO, SituacaoDaFatura.ABERTA);
    private static final FaturasDoCartao SEM_COMPRAS = new FaturasDoCartao(BigDecimal.ZERO, null, ABERTA);

    private static final UUID DONO = UUID.fromString("00000000-0000-0000-0000-0000000000aa");

    @Mock
    private CartaoRepository cartoes;

    @Mock
    private FaturaService faturas;

    @Mock
    private UsuarioAtual usuarioAtual;

    private CartaoService service;

    @BeforeEach
    void preparar() {
        service = new CartaoService(cartoes, faturas, usuarioAtual);
        lenient().when(faturas.resumir(any(Cartao.class))).thenReturn(SEM_COMPRAS);
        lenient().when(usuarioAtual.id()).thenReturn(DONO);
        lenient().when(cartoes.save(any(Cartao.class))).thenAnswer(chamada -> chamada.getArgument(0));
    }

    private static CartaoRequest pedido(String apelido) {
        return new CartaoRequest(apelido, "roxo", 28, 5, new BigDecimal("3000.00"), true);
    }

    /** Um cartão que já está no banco. */
    private Cartao existente(String apelido) {
        Cartao cartao = new Cartao(DONO, apelido, "azul", 10, 17, null, false);
        UUID id = UUID.randomUUID();
        ReflectionTestUtils.setField(cartao, "id", id);
        lenient().when(cartoes.findByIdAndUsuarioId(id, DONO)).thenReturn(Optional.of(cartao));
        return cartao;
    }

    @Test
    void criarGuardaOApelidoSemEspacosNasPontasEComecaEmUso() {
        CartaoResponse criado = service.criar(pedido("  Roxinho  "));

        assertThat(criado.apelido()).isEqualTo("Roxinho");
        assertThat(criado.limite()).isEqualByComparingTo("3000.00");
        assertThat(criado.nasProximasContas()).isTrue();
        assertThat(criado.arquivado()).isFalse();
        assertThat(criado.temCompras()).isFalse();
    }

    @Test
    void apelidoComNumeroDeCartaoDa400ExplicandoOMotivo() {
        for (String apelido : new String[]{"4111111111111111", "Meu 4111 1111 1111 1111", "4111-1111.1111/1111",
                "1234567890123"}) {
            assertThatThrownBy(() -> service.criar(pedido(apelido))).as(apelido)
                    .isInstanceOfSatisfying(CampoInvalidoException.class, erro ->
                            assertThat(erro.getBody().getProperties().get("erros")).isEqualTo(List.of(new ErroDeCampo(
                                    "apelido", "Isso parece o número do cartão. Por segurança, o Guardá não guarda "
                                    + "esse número: use só um apelido."))));
        }
        verify(cartoes, never()).save(any());
    }

    @Test
    void apelidoComPoucosNumerosPode() {
        assertThat(service.criar(pedido("Final 1234")).apelido()).isEqualTo("Final 1234");
        assertThat(service.criar(pedido("123456789012")).apelido()).isEqualTo("123456789012");
    }

    @Test
    void editarTambemRecusaONumeroENaoMudaNada() {
        Cartao cartao = existente("Azulzinho");

        assertThatThrownBy(() -> service.atualizar(cartao.getId(), pedido("4111 1111 1111 1111")))
                .isInstanceOf(CampoInvalidoException.class);
        assertThat(cartao.getApelido()).isEqualTo("Azulzinho");
        assertThat(cartao.getDiaFechamento()).isEqualTo(10);
    }

    @Test
    void editarTrocaTudoMenosASituacao() {
        Cartao cartao = existente("Azulzinho");
        cartao.arquivar(true);

        CartaoResponse editado = service.atualizar(cartao.getId(), new CartaoRequest("Roxinho", "roxo", 28, 5, null, true));

        assertThat(editado).isEqualTo(new CartaoResponse(cartao.getId(), "Roxinho", "roxo", 28, 5, null, true, true,
                false, BigDecimal.ZERO, null, ABERTA));
    }

    @Test
    void listarDizQuaisTemCompras() {
        Cartao comCompras = existente("Azulzinho");
        Cartao vazio = existente("Roxinho");
        when(cartoes.findDaPessoa(DONO)).thenReturn(List.of(comCompras, vazio));
        when(cartoes.findIdsComCompras(DONO)).thenReturn(List.of(comCompras.getId()));
        when(faturas.resumir(List.of(comCompras, vazio))).thenReturn(Map.of(
                comCompras.getId(), new FaturasDoCartao(BigDecimal.TEN, null, ABERTA), vazio.getId(), SEM_COMPRAS));

        List<CartaoResponse> lista = service.listar();

        assertThat(lista).extracting(CartaoResponse::temCompras).containsExactly(true, false);
        assertThat(lista).extracting(CartaoResponse::limiteUsado).containsExactly(BigDecimal.TEN, BigDecimal.ZERO);
    }

    @Test
    void arquivarEDesarquivarPodemRepetir() {
        Cartao cartao = existente("Azulzinho");

        assertThat(service.arquivar(cartao.getId(), true).arquivado()).isTrue();
        assertThat(service.arquivar(cartao.getId(), true).arquivado()).isTrue();
        assertThat(service.arquivar(cartao.getId(), false).arquivado()).isFalse();
    }

    @Test
    void excluirComComprasDa409ENaoApaga() {
        Cartao cartao = existente("Azulzinho");
        when(cartoes.temCompras(cartao.getId(), DONO)).thenReturn(true);

        assertThatThrownBy(() -> service.excluir(cartao.getId())).isInstanceOf(CartaoComComprasException.class);
        verify(cartoes, never()).delete(any());
    }

    @Test
    void compraQueEntrouDuranteAExclusaoTambemDa409() {
        Cartao cartao = existente("Azulzinho");
        doThrow(new DataIntegrityViolationException("x", new RuntimeException("viola fk_cartao_lancamento_cartao")))
                .when(cartoes).flush();

        assertThatThrownBy(() -> service.excluir(cartao.getId())).isInstanceOf(CartaoComComprasException.class);
    }

    @Test
    void cartaoDeOutraPessoaOuInexistenteDa404() {
        UUID id = UUID.randomUUID();
        when(cartoes.findByIdAndUsuarioId(id, DONO)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.buscar(id)).isInstanceOf(CartaoNaoEncontradoException.class);
        assertThatThrownBy(() -> service.atualizar(id, pedido("x"))).isInstanceOf(CartaoNaoEncontradoException.class);
        assertThatThrownBy(() -> service.arquivar(id, true)).isInstanceOf(CartaoNaoEncontradoException.class);
        assertThatThrownBy(() -> service.excluir(id)).isInstanceOf(CartaoNaoEncontradoException.class);
    }
}
