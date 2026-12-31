package io.github.igorpacheco1.guarda.cartao;

import io.github.igorpacheco1.guarda.cartao.dto.LancarCompraRequest;
import io.github.igorpacheco1.guarda.categoria.Categoria;
import io.github.igorpacheco1.guarda.categoria.TipoCategoria;
import io.github.igorpacheco1.guarda.shared.CampoInvalidoException;
import io.github.igorpacheco1.guarda.shared.ErroDeCampo;
import io.github.igorpacheco1.guarda.transacao.TransacaoConflitanteException;
import io.github.igorpacheco1.guarda.transacao.TransacaoExcluidaException;
import io.github.igorpacheco1.guarda.transacao.TransacaoRepository;
import io.github.igorpacheco1.guarda.transacao.TransacaoService;
import io.github.igorpacheco1.guarda.usuario.UsuarioAtual;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * O que o {@link CompraNoCartaoService} recusa (#404), sem Spring e sem banco. O que ele grava é conferido no
 * {@link CompraNoCartaoApiTests}, com o banco de verdade.
 */
@ExtendWith(MockitoExtension.class)
class CompraNoCartaoServiceTests {

    private static final UUID DONO = UUID.fromString("00000000-0000-0000-0000-0000000000aa");
    private static final UUID CARTAO = UUID.fromString("00000000-0000-0000-0000-0000000000c1");
    private static final UUID VESTUARIO = UUID.fromString("00000000-0000-0000-0000-0000000000d1");
    private static final UUID REEMBOLSO = UUID.fromString("00000000-0000-0000-0000-0000000000d2");

    @Mock
    private CartaoRepository cartoes;

    @Mock
    private CartaoLancamentoRepository parcelas;

    @Mock
    private TransacaoRepository transacoes;

    @Mock
    private TransacaoService transacaoService;

    @Mock
    private UsuarioAtual usuarioAtual;

    private CompraNoCartaoService service;

    @BeforeEach
    void preparar() {
        service = new CompraNoCartaoService(cartoes, parcelas, transacoes, transacaoService, usuarioAtual);
        lenient().when(usuarioAtual.id()).thenReturn(DONO);
        // Fecha 28, vence 5: a compra de 29/12/2026 é da fatura de fevereiro.
        Cartao cartao = new Cartao(DONO, "Roxinho", "roxo", 28, 5, null, true);
        ReflectionTestUtils.setField(cartao, "id", CARTAO);
        lenient().when(cartoes.findByIdAndUsuarioId(CARTAO, DONO)).thenReturn(Optional.of(cartao));
        lenient().when(transacaoService.buscarCategoria(VESTUARIO)).thenReturn(categoria(VESTUARIO, TipoCategoria.DESPESA));
        lenient().when(transacaoService.buscarCategoria(REEMBOLSO)).thenReturn(categoria(REEMBOLSO, TipoCategoria.RECEITA));
    }

    @AfterEach
    void nadaFoiGravado() {
        verify(parcelas, never()).save(any());
    }

    private static Categoria categoria(UUID id, TipoCategoria tipo) {
        Categoria categoria = new Categoria("Categoria", tipo, DONO);
        ReflectionTestUtils.setField(categoria, "id", id);
        return categoria;
    }

    private static LancarCompraRequest pedido(UUID id, String valor, UUID categoria, int parcelas, String fatura) {
        return new LancarCompraRequest(id, new BigDecimal(valor), LocalDate.of(2026, 12, 29), "Tênis", categoria, parcelas,
                fatura);
    }

    private void recusa(LancarCompraRequest pedido, String campo, String mensagem) {
        assertThatThrownBy(() -> service.lancar(CARTAO, pedido)).isInstanceOfSatisfying(CampoInvalidoException.class,
                erro -> assertThat(erro.getBody().getProperties().get("erros"))
                        .isEqualTo(List.of(new ErroDeCampo(campo, mensagem))));
    }

    @Test
    void estornoParceladoDa400() {
        recusa(pedido(null, "50.00", REEMBOLSO, 2, null), "parcelas", "O estorno é sempre à vista: use 1 parcela.");
    }

    @Test
    void valorQueDariaParcelaDeZeroCentavoDa400() {
        recusa(pedido(null, "0.02", VESTUARIO, 3, null), "parcelas", "O valor é pequeno demais para tantas parcelas.");
    }

    @Test
    void faturaLongeDaCalculadaDa400() {
        for (String longe : new String[]{"2026-12", "2027-04", "2062-02"}) {
            recusa(pedido(null, "50.00", VESTUARIO, 1, longe), "fatura",
                    "Escolha a fatura de 02/2027, a anterior ou a próxima.");
        }
    }

    @Test
    void compraExcluidaNaoVolta() {
        UUID id = UUID.randomUUID();
        when(transacoes.foiExcluida(id, DONO)).thenReturn(true);

        assertThatThrownBy(() -> service.lancar(CARTAO, pedido(id, "50.00", VESTUARIO, 1, null)))
                .isInstanceOf(TransacaoExcluidaException.class);
    }

    @Test
    void idQueJaEDeOutraCoisaDa409() {
        // O mock devolve 0 linhas gravadas: o id já está em uso, e não por uma compra desta pessoa.
        assertThatThrownBy(() -> service.lancar(CARTAO, pedido(UUID.randomUUID(), "50.00", VESTUARIO, 1, null)))
                .isInstanceOf(TransacaoConflitanteException.class);
    }

    @Test
    void cartaoOuCompraQueNaoExisteDa404() {
        UUID outro = UUID.randomUUID();

        assertThatThrownBy(() -> service.lancar(outro, pedido(null, "50.00", VESTUARIO, 1, null)))
                .isInstanceOf(CartaoNaoEncontradoException.class);
        assertThatThrownBy(() -> service.buscar(outro)).isInstanceOf(CompraNaoEncontradaException.class);
        assertThatThrownBy(() -> service.excluir(outro)).isInstanceOf(CompraNaoEncontradaException.class);
    }
}
