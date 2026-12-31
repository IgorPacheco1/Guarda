package io.github.igorpacheco1.guarda.conta;

import io.github.igorpacheco1.guarda.categoria.Categoria;
import io.github.igorpacheco1.guarda.categoria.TipoCategoria;
import io.github.igorpacheco1.guarda.conta.dto.PagarContaRequest;
import io.github.igorpacheco1.guarda.shared.CampoInvalidoException;
import io.github.igorpacheco1.guarda.shared.ErroDeCampo;
import io.github.igorpacheco1.guarda.transacao.ResultadoDaCriacao;
import io.github.igorpacheco1.guarda.transacao.TransacaoService;
import io.github.igorpacheco1.guarda.transacao.dto.CriarTransacaoRequest;
import io.github.igorpacheco1.guarda.transacao.dto.TransacaoResponse;
import io.github.igorpacheco1.guarda.usuario.UsuarioAtual;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InOrder;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.test.util.ReflectionTestUtils;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * As regras do {@link PagamentoDeContaService} (#303), sem Spring e sem banco. O que depende do
 * banco de verdade (a transação única, a cascata, o saldo) fica no {@link PagamentoDeContaApiTests}.
 */
@ExtendWith(MockitoExtension.class)
class PagamentoDeContaServiceTests {

    private static final UUID DONO = UUID.fromString("00000000-0000-0000-0000-0000000000aa");
    private static final UUID MORADIA = UUID.fromString("00000000-0000-0000-0000-0000000000c1");
    private static final UUID LANCAMENTO = UUID.fromString("00000000-0000-0000-0000-0000000000f1");
    private static final LocalDate VENCIMENTO = LocalDate.of(2026, 12, 10);

    @Mock
    private ContaRepository contas;

    @Mock
    private ContaPagamentoRepository pagamentos;

    @Mock
    private TransacaoService transacoes;

    @Mock
    private UsuarioAtual usuarioAtual;

    private PagamentoDeContaService service;

    private Categoria moradia;
    private Conta internet;

    @BeforeEach
    void preparar() {
        service = new PagamentoDeContaService(contas, pagamentos, transacoes, usuarioAtual);
        lenient().when(usuarioAtual.id()).thenReturn(DONO);
        moradia = new Categoria("Moradia", TipoCategoria.DESPESA, DONO);
        ReflectionTestUtils.setField(moradia, "id", MORADIA);
        internet = new Conta(DONO, moradia, "Internet", new BigDecimal("99.90"), LocalDate.of(2026, 11, 10),
                Repeticao.MENSAL, null, null);
        ReflectionTestUtils.setField(internet, "id", UUID.randomUUID());
        lenient().when(contas.findByIdAndUsuarioId(internet.getId(), DONO)).thenReturn(Optional.of(internet));
    }

    private static PagarContaRequest pedido(LocalDate vencimento, String valor) {
        return new PagarContaRequest(vencimento, new BigDecimal(valor), LocalDate.of(2026, 12, 8));
    }

    private void transacaoCriada() {
        TransacaoResponse lancamento = new TransacaoResponse(LANCAMENTO, new BigDecimal("104.50"),
                LocalDate.of(2026, 12, 8), "Internet",
                new TransacaoResponse.CategoriaResumo(MORADIA, "Moradia", TipoCategoria.DESPESA, "home", "azul"),
                null);
        when(transacoes.criar(any())).thenReturn(new ResultadoDaCriacao(lancamento, true));
    }

    @SuppressWarnings("unchecked")
    private static String campoDoErro(Throwable erro) {
        List<ErroDeCampo> erros = (List<ErroDeCampo>) ((CampoInvalidoException) erro).getBody().getProperties().get("erros");
        return erros.getFirst().campo();
    }

    // ---------------------------------------------------------------- pagar

    @Test
    void pagarCriaOLancamentoComOsDadosDaContaEOValorConfirmado() {
        transacaoCriada();

        TransacaoResponse lancamento = service.pagar(internet.getId(), pedido(VENCIMENTO, "104.50"));

        ArgumentCaptor<CriarTransacaoRequest> criado = ArgumentCaptor.forClass(CriarTransacaoRequest.class);
        verify(transacoes).criar(criado.capture());
        assertThat(criado.getValue().id()).isNull();
        assertThat(criado.getValue().valor()).isEqualByComparingTo("104.50");
        assertThat(criado.getValue().data()).isEqualTo(LocalDate.of(2026, 12, 8));
        assertThat(criado.getValue().descricao()).isEqualTo("Internet");
        assertThat(criado.getValue().categoriaId()).isEqualTo(MORADIA);
        assertThat(lancamento.id()).isEqualTo(LANCAMENTO);

        ArgumentCaptor<ContaPagamento> pagamento = ArgumentCaptor.forClass(ContaPagamento.class);
        verify(pagamentos).saveAndFlush(pagamento.capture());
        assertThat(pagamento.getValue().getUsuarioId()).isEqualTo(DONO);
        assertThat(pagamento.getValue().getContaId()).isEqualTo(internet.getId());
        assertThat(pagamento.getValue().getVencimento()).isEqualTo(VENCIMENTO);
        assertThat(pagamento.getValue().getTransacaoId()).isEqualTo(LANCAMENTO);
    }

    @Test
    void dataQueNaoEhVencimentoDa400SemCriarNada() {
        assertThatThrownBy(() -> service.pagar(internet.getId(), pedido(LocalDate.of(2026, 12, 11), "99.90")))
                .satisfies(erro -> assertThat(campoDoErro(erro)).isEqualTo("vencimento"));
        verify(transacoes, never()).criar(any());
    }

    @Test
    void vencimentoJaPagoDa409SemCriarOutroLancamento() {
        ContaPagamento existente = new ContaPagamento(DONO, internet.getId(), VENCIMENTO, LANCAMENTO);
        when(pagamentos.findByUsuarioIdAndContaIdAndVencimento(DONO, internet.getId(), VENCIMENTO))
                .thenReturn(Optional.of(existente));

        assertThatThrownBy(() -> service.pagar(internet.getId(), pedido(VENCIMENTO, "99.90")))
                .isInstanceOf(VencimentoJaPagoException.class);
        verify(transacoes, never()).criar(any());
    }

    @Test
    void doisPagamentosAoMesmoTempoDao409() {
        transacaoCriada();
        when(pagamentos.saveAndFlush(any())).thenThrow(new DataIntegrityViolationException("uk_conta_pagamento_vencimento"));

        assertThatThrownBy(() -> service.pagar(internet.getId(), pedido(VENCIMENTO, "99.90")))
                .isInstanceOf(VencimentoJaPagoException.class);
    }

    @Test
    void contaDeOutraPessoaOuInexistenteDa404() {
        UUID qualquer = UUID.randomUUID();

        assertThatThrownBy(() -> service.pagar(qualquer, pedido(VENCIMENTO, "99.90")))
                .isInstanceOf(ContaNaoEncontradaException.class);
        assertThatThrownBy(() -> service.desfazer(qualquer, VENCIMENTO))
                .isInstanceOf(ContaNaoEncontradaException.class);
    }

    // ---------------------------------------------------------------- desfazer

    @Test
    void desfazerApagaOPagamentoEOLancamento() {
        ContaPagamento pagamento = new ContaPagamento(DONO, internet.getId(), VENCIMENTO, LANCAMENTO);
        when(pagamentos.findByUsuarioIdAndContaIdAndVencimento(DONO, internet.getId(), VENCIMENTO))
                .thenReturn(Optional.of(pagamento));

        service.desfazer(internet.getId(), VENCIMENTO);

        InOrder ordem = inOrder(pagamentos, transacoes);
        ordem.verify(pagamentos).delete(pagamento);
        ordem.verify(transacoes).excluir(LANCAMENTO);
    }

    @Test
    void desfazerVencimentoNaoPagoDa404() {
        assertThatThrownBy(() -> service.desfazer(internet.getId(), VENCIMENTO))
                .isInstanceOf(PagamentoNaoEncontradoException.class);
        verify(transacoes, never()).excluir(any());
    }
}
