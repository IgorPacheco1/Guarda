package io.github.igorpacheco1.guarda.conta;

import io.github.igorpacheco1.guarda.categoria.Categoria;
import io.github.igorpacheco1.guarda.categoria.CategoriaRepository;
import io.github.igorpacheco1.guarda.categoria.TipoCategoria;
import io.github.igorpacheco1.guarda.conta.ContaPagamentoRepository.PagamentoComLancamento;
import io.github.igorpacheco1.guarda.conta.dto.ContaRequest;
import io.github.igorpacheco1.guarda.conta.dto.ContaResponse;
import io.github.igorpacheco1.guarda.conta.dto.VencimentoResponse;
import io.github.igorpacheco1.guarda.shared.CampoInvalidoException;
import io.github.igorpacheco1.guarda.shared.ErroDeCampo;
import io.github.igorpacheco1.guarda.usuario.UsuarioAtual;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.groups.Tuple.tuple;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * As regras do {@link ContaService} (#302), sem Spring e sem banco: os repositórios são simulados
 * com Mockito. Hoje é 07/12/2026 (relógio parado), para as regras de data darem sempre o mesmo
 * resultado.
 */
@ExtendWith(MockitoExtension.class)
class ContaServiceTests {

    private static final UUID DONO = UUID.fromString("00000000-0000-0000-0000-0000000000aa");
    private static final UUID MORADIA = UUID.fromString("00000000-0000-0000-0000-0000000000c1");
    private static final LocalDate HOJE = LocalDate.of(2026, 12, 7);

    @Mock
    private ContaRepository contas;

    @Mock
    private ContaPagamentoRepository pagamentos;

    @Mock
    private CategoriaRepository categorias;

    @Mock
    private UsuarioAtual usuarioAtual;

    private ContaService service;

    private Categoria moradia;

    @BeforeEach
    void preparar() {
        Clock hoje = Clock.fixed(Instant.parse("2026-12-07T12:00:00Z"), ZoneOffset.UTC);
        service = new ContaService(contas, pagamentos, categorias, usuarioAtual, hoje);
        lenient().when(usuarioAtual.id()).thenReturn(DONO);
        moradia = new Categoria("Moradia", TipoCategoria.DESPESA, DONO);
        ReflectionTestUtils.setField(moradia, "id", MORADIA);
        lenient().when(categorias.findVisivelPorId(MORADIA, DONO)).thenReturn(Optional.of(moradia));
        lenient().when(contas.save(any(Conta.class))).thenAnswer(chamada -> chamada.getArgument(0));
    }

    private static ContaRequest pedido(Repeticao repeticao, Integer parcelas, LocalDate vencimento) {
        return new ContaRequest("  Aluguel  ", new BigDecimal("1200.00"), MORADIA, vencimento, repeticao, parcelas, null);
    }

    private static ContaRequest porMeses(Repeticao repeticao, Integer meses, LocalDate vencimento) {
        return new ContaRequest("Academia", new BigDecimal("99.90"), MORADIA, vencimento, repeticao,
                repeticao == Repeticao.PARCELADA ? 10 : null, meses);
    }

    private Conta conta(String descricao, LocalDate primeiro, Repeticao repeticao, Integer parcelas) {
        Conta conta = new Conta(DONO, moradia, descricao, new BigDecimal("100.00"), primeiro, repeticao, parcelas, null);
        ReflectionTestUtils.setField(conta, "id", UUID.randomUUID());
        return conta;
    }

    /** O campo que o erro aponta (lista {@code erros} do ProblemDetail, como nos erros de validação). */
    private static String campoDoErro(Throwable erro) {
        return errosDe(erro).getFirst().campo();
    }

    @SuppressWarnings("unchecked")
    private static List<ErroDeCampo> errosDe(Throwable erro) {
        return (List<ErroDeCampo>) ((CampoInvalidoException) erro).getBody().getProperties().get("erros");
    }

    // ---------------------------------------------------------------- criar e editar

    @Test
    void criarGuardaADescricaoSemEspacosNasPontas() {
        ContaResponse criada = service.criar(pedido(Repeticao.MENSAL, null, HOJE));

        assertThat(criada.descricao()).isEqualTo("Aluguel");
        assertThat(criada.repeticao()).isEqualTo(Repeticao.MENSAL);
        assertThat(criada.ultimoVencimento()).isNull();
        assertThat(criada.categoria().nome()).isEqualTo("Moradia");
    }

    @Test
    void parceladaDizOUltimoVencimento() {
        ContaResponse criada = service.criar(pedido(Repeticao.PARCELADA, 10, LocalDate.of(2026, 10, 20)));

        assertThat(criada.parcelas()).isEqualTo(10);
        assertThat(criada.ultimoVencimento()).isEqualTo(LocalDate.of(2027, 7, 20));
    }

    @Test
    void categoriaQueAPessoaNaoEnxergaDa400NoCampoDaCategoria() {
        UUID alheia = UUID.randomUUID();
        ContaRequest request = new ContaRequest("Aluguel", BigDecimal.TEN, alheia, HOJE, Repeticao.MENSAL, null, null);
        when(categorias.findVisivelPorId(alheia, DONO)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.criar(request))
                .isInstanceOfSatisfying(CampoInvalidoException.class,
                        erro -> assertThat(campoDoErro(erro)).isEqualTo("categoriaId"));
        verify(contas, never()).save(any());
    }

    @Test
    void parceladaSemParcelasOuForaDe2A120Da400() {
        for (Integer parcelas : new Integer[]{null, 1, 121}) {
            assertThatThrownBy(() -> service.criar(pedido(Repeticao.PARCELADA, parcelas, HOJE)))
                    .as("parcelas = %s", parcelas)
                    .isInstanceOfSatisfying(CampoInvalidoException.class,
                            erro -> assertThat(campoDoErro(erro)).isEqualTo("parcelas"));
        }
    }

    @Test
    void parcelasEmContaQueNaoEParceladaDa400() {
        assertThatThrownBy(() -> service.criar(pedido(Repeticao.MENSAL, 3, HOJE)))
                .isInstanceOfSatisfying(CampoInvalidoException.class,
                        erro -> assertThat(campoDoErro(erro)).isEqualTo("parcelas"));
    }

    // ---------------------------------------------------------------- todo mês com fim (#400)

    @Test
    void todoMesComFimDizOUltimoVencimento() {
        ContaResponse criada = service.criar(porMeses(Repeticao.MENSAL, 12, LocalDate.of(2027, 1, 5)));

        assertThat(criada.meses()).isEqualTo(12);
        assertThat(criada.parcelas()).isNull();
        assertThat(criada.ultimoVencimento()).isEqualTo(LocalDate.of(2027, 12, 5));
    }

    @Test
    void mesesForaDe2A120OuForaDaMensalDa400() {
        for (Integer meses : new Integer[]{0, 1, 121}) {
            assertThatThrownBy(() -> service.criar(porMeses(Repeticao.MENSAL, meses, HOJE))).as("meses = %s", meses)
                    .satisfies(erro -> assertThat(campoDoErro(erro)).isEqualTo("meses"));
        }
        for (Repeticao outra : new Repeticao[]{Repeticao.NAO_REPETE, Repeticao.ANUAL, Repeticao.PARCELADA}) {
            assertThatThrownBy(() -> service.criar(porMeses(outra, 12, HOJE))).as("repeticao = %s", outra)
                    .satisfies(erro -> assertThat(campoDoErro(erro)).isEqualTo("meses"));
        }
    }

    @Test
    void editarNaoAceitaUmFimAntesDeUmVencimentoJaPago() {
        Conta academia = conta("Academia", LocalDate.of(2026, 10, 5), Repeticao.MENSAL, null);
        when(contas.findByIdAndUsuarioId(academia.getId(), DONO)).thenReturn(Optional.of(academia));
        when(pagamentos.buscarUltimoVencimentoPago(DONO, academia.getId()))
                .thenReturn(Optional.of(LocalDate.of(2026, 12, 5)));

        // 2 meses acabaria em novembro, e dezembro já foi pago.
        assertThatThrownBy(() -> service.atualizar(academia.getId(),
                porMeses(Repeticao.MENSAL, 2, LocalDate.of(2026, 10, 5))))
                .satisfies(erro -> assertThat(errosDe(erro)).containsExactly(new ErroDeCampo("meses",
                        "O vencimento de 05/12/2026 já foi pago. A conta precisa ir pelo menos até ele.")));
        assertThat(academia.getMeses()).isNull();

        // 3 meses vai até dezembro. O dia também mudou, para antes do pago: o mês é o mesmo, e vale.
        ContaResponse editada = service.atualizar(academia.getId(),
                porMeses(Repeticao.MENSAL, 3, LocalDate.of(2026, 10, 1)));
        assertThat(editada.ultimoVencimento()).isEqualTo(LocalDate.of(2026, 12, 1));
    }

    @Test
    void tirarOFimNaoPrecisaConferirOsPagos() {
        Conta academia = new Conta(DONO, moradia, "Academia", BigDecimal.TEN, LocalDate.of(2026, 10, 5),
                Repeticao.MENSAL, null, 3);
        ReflectionTestUtils.setField(academia, "id", UUID.randomUUID());
        when(contas.findByIdAndUsuarioId(academia.getId(), DONO)).thenReturn(Optional.of(academia));

        ContaResponse editada = service.atualizar(academia.getId(),
                porMeses(Repeticao.MENSAL, null, LocalDate.of(2026, 10, 5)));

        assertThat(editada.meses()).isNull();
        assertThat(editada.ultimoVencimento()).isNull();
        verify(pagamentos, never()).buscarUltimoVencimentoPago(any(), any());
    }

    @Test
    void primeiroVencimentoFicaEntre1AnoAtrasE2AnosAFrente() {
        service.criar(pedido(Repeticao.MENSAL, null, LocalDate.of(2025, 12, 7)));
        service.criar(pedido(Repeticao.MENSAL, null, LocalDate.of(2028, 12, 7)));

        assertThatThrownBy(() -> service.criar(pedido(Repeticao.MENSAL, null, LocalDate.of(2025, 12, 6))))
                .satisfies(erro -> assertThat(campoDoErro(erro)).isEqualTo("primeiroVencimento"));
        assertThatThrownBy(() -> service.criar(pedido(Repeticao.MENSAL, null, LocalDate.of(2028, 12, 8))))
                .satisfies(erro -> assertThat(campoDoErro(erro)).isEqualTo("primeiroVencimento"));
    }

    @Test
    void editarSemMudarUmVencimentoAntigoNaoConfereAData() {
        Conta antiga = conta("Aluguel", LocalDate.of(2024, 1, 5), Repeticao.MENSAL, null);
        when(contas.findByIdAndUsuarioId(antiga.getId(), DONO)).thenReturn(Optional.of(antiga));

        ContaResponse editada = service.atualizar(antiga.getId(),
                new ContaRequest("Aluguel novo", new BigDecimal("1350.00"), MORADIA, LocalDate.of(2024, 1, 5),
                        Repeticao.MENSAL, null, null));

        assertThat(editada.descricao()).isEqualTo("Aluguel novo");
        assertThat(antiga.getValor()).isEqualByComparingTo("1350.00");
    }

    @Test
    void contaDeOutraPessoaOuInexistenteDa404() {
        UUID id = UUID.randomUUID();
        when(contas.findByIdAndUsuarioId(id, DONO)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.buscar(id)).isInstanceOf(ContaNaoEncontradaException.class);
        assertThatThrownBy(() -> service.excluir(id)).isInstanceOf(ContaNaoEncontradaException.class);
        verify(contas, never()).delete(any());
    }

    // ---------------------------------------------------------------- vencimentos

    private record Pago(UUID getContaId, LocalDate getVencimento, UUID getTransacaoId, BigDecimal getValor,
                        LocalDate getData) implements PagamentoComLancamento {
    }

    @Test
    void cadaVencimentoTemASituacaoEAsAtrasadasDeAntesDoPeriodoTambemVem() {
        Conta aluguel = conta("Aluguel", LocalDate.of(2026, 9, 5), Repeticao.MENSAL, null);
        Conta internet = conta("Internet", LocalDate.of(2026, 12, 7), Repeticao.MENSAL, null);
        UUID lancamento = UUID.randomUUID();
        when(contas.findDaPessoa(DONO)).thenReturn(List.of(aluguel, internet));
        when(pagamentos.findComLancamento(any(), anyCollection())).thenReturn(List.of(
                new Pago(aluguel.getId(), LocalDate.of(2026, 11, 5), lancamento, new BigDecimal("1210.00"),
                        LocalDate.of(2026, 11, 6))));

        List<VencimentoResponse> vencimentos = service.vencimentos(LocalDate.of(2026, 11, 1), LocalDate.of(2026, 12, 31));

        assertThat(vencimentos)
                .extracting(VencimentoResponse::descricao, VencimentoResponse::vencimento, VencimentoResponse::situacao)
                .containsExactly(
                        // Antes do período (novembro): só as atrasadas.
                        tuple("Aluguel", LocalDate.of(2026, 9, 5), SituacaoDoVencimento.ATRASADA),
                        tuple("Aluguel", LocalDate.of(2026, 10, 5), SituacaoDoVencimento.ATRASADA),
                        tuple("Aluguel", LocalDate.of(2026, 11, 5), SituacaoDoVencimento.PAGA),
                        tuple("Aluguel", LocalDate.of(2026, 12, 5), SituacaoDoVencimento.ATRASADA),
                        // Vence hoje: ainda em aberto.
                        tuple("Internet", LocalDate.of(2026, 12, 7), SituacaoDoVencimento.EM_ABERTO));
        VencimentoResponse pago = vencimentos.get(2);
        assertThat(pago.pagamento().transacaoId()).isEqualTo(lancamento);
        assertThat(pago.pagamento().valor()).isEqualByComparingTo("1210.00");
        assertThat(vencimentos.get(0).pagamento()).isNull();
    }

    /** Às 22h de Brasília já é amanhã em UTC: a conta de hoje ainda não está atrasada (#413). */
    @Test
    void deNoiteAContaDeHojeContinuaEmAberto() {
        Clock noite = Clock.fixed(Instant.parse("2026-12-08T01:00:00Z"), ZoneOffset.UTC);
        ContaService deNoite = new ContaService(contas, pagamentos, categorias, usuarioAtual, noite);
        Conta internet = conta("Internet", HOJE, Repeticao.NAO_REPETE, null);
        when(contas.findDaPessoa(DONO)).thenReturn(List.of(internet));
        when(pagamentos.findComLancamento(any(), anyCollection())).thenReturn(List.of());

        assertThat(deNoite.vencimentos(HOJE, HOJE)).extracting(VencimentoResponse::situacao)
                .containsExactly(SituacaoDoVencimento.EM_ABERTO);
    }

    @Test
    void atrasadasDeMaisDe1AnoNaoAparecem() {
        Conta antiga = conta("Academia", LocalDate.of(2024, 1, 10), Repeticao.MENSAL, null);
        when(contas.findDaPessoa(DONO)).thenReturn(List.of(antiga));
        when(pagamentos.findComLancamento(any(), anyCollection())).thenReturn(List.of());

        List<VencimentoResponse> vencimentos = service.vencimentos(LocalDate.of(2026, 12, 1), LocalDate.of(2026, 12, 31));

        // De 07/12/2025 para cá: a primeira atrasada é 10/12/2025; 10/11/2025 já ficou de fora.
        assertThat(vencimentos).first().extracting(VencimentoResponse::vencimento).isEqualTo(LocalDate.of(2025, 12, 10));
        assertThat(vencimentos).hasSize(13);
    }

    @Test
    void parcelaVemNumerada() {
        Conta carro = conta("Carro", LocalDate.of(2026, 10, 20), Repeticao.PARCELADA, 10);
        when(contas.findDaPessoa(DONO)).thenReturn(List.of(carro));
        when(pagamentos.findComLancamento(any(), anyCollection())).thenReturn(List.of());

        List<VencimentoResponse> vencimentos = service.vencimentos(LocalDate.of(2026, 12, 8), LocalDate.of(2026, 12, 31));

        // Outubro e novembro atrasados (antes do período) e a parcela 3 de dezembro.
        assertThat(vencimentos).extracting(VencimentoResponse::parcela, VencimentoResponse::parcelas)
                .containsExactly(tuple(1, 10), tuple(2, 10), tuple(3, 10));
    }

    @Test
    void contaDe12MesesTem12VencimentosNumeradosEDepoisSome() {
        Conta academia = new Conta(DONO, moradia, "Academia", BigDecimal.TEN, LocalDate.of(2027, 1, 5),
                Repeticao.MENSAL, null, 12);
        ReflectionTestUtils.setField(academia, "id", UUID.randomUUID());
        when(contas.findDaPessoa(DONO)).thenReturn(List.of(academia));
        when(pagamentos.findComLancamento(any(), anyCollection())).thenReturn(List.of());

        List<VencimentoResponse> vencimentos = service.vencimentos(HOJE, HOJE.plusYears(2));

        assertThat(vencimentos).hasSize(12);
        assertThat(vencimentos).first().extracting(VencimentoResponse::parcela, VencimentoResponse::parcelas)
                .containsExactly(1, 12);
        assertThat(vencimentos).last().extracting(VencimentoResponse::vencimento, VencimentoResponse::parcela)
                .containsExactly(LocalDate.of(2027, 12, 5), 12);
        assertThat(service.vencimentos(LocalDate.of(2028, 1, 1), LocalDate.of(2028, 12, 31))).isEmpty();
    }

    @Test
    void semContasNaoConsultaOsPagamentos() {
        when(contas.findDaPessoa(DONO)).thenReturn(List.of());

        assertThat(service.vencimentos(HOJE, HOJE)).isEmpty();
        verify(pagamentos, never()).findComLancamento(any(), anyCollection());
    }

    @Test
    void periodoInvalidoDa400() {
        assertThatThrownBy(() -> service.vencimentos(null, HOJE)).satisfies(erro -> assertThat(campoDoErro(erro)).isEqualTo("de"));
        assertThatThrownBy(() -> service.vencimentos(HOJE, null)).satisfies(erro -> assertThat(campoDoErro(erro)).isEqualTo("ate"));
        assertThatThrownBy(() -> service.vencimentos(HOJE, HOJE.minusDays(1))).satisfies(erro -> assertThat(campoDoErro(erro)).isEqualTo("ate"));
        assertThatThrownBy(() -> service.vencimentos(HOJE, HOJE.plusYears(2).plusDays(1))).satisfies(erro -> assertThat(campoDoErro(erro)).isEqualTo("ate"));
    }
}
