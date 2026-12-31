package io.github.igorpacheco1.guarda.cartao;

import io.github.igorpacheco1.guarda.cartao.dto.ResumoDaFatura;
import io.github.igorpacheco1.guarda.usuario.UsuarioAtual;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.when;

/** A situação das faturas, a que falta pagar e o limite usado (#405), sem Spring e sem banco. */
@ExtendWith(MockitoExtension.class)
class FaturaServiceTests {

    /** Fecha 28, vence 5. Em 03/01/2027, a aberta é a de fevereiro. */
    private static final CicloDaFatura CICLO = new CicloDaFatura(28, 5);
    private static final LocalDate HOJE = LocalDate.of(2027, 1, 3);
    private static final YearMonth DEZEMBRO = YearMonth.of(2026, 12);
    private static final YearMonth JANEIRO = YearMonth.of(2027, 1);
    private static final YearMonth FEVEREIRO = YearMonth.of(2027, 2);
    private static final YearMonth MARCO = YearMonth.of(2027, 3);

    @Mock
    private CartaoRepository cartoes;

    @Mock
    private CartaoLancamentoRepository parcelas;

    @Mock
    private CartaoFaturaPagaRepository pagas;

    @Mock
    private UsuarioAtual usuarioAtual;

    private static BigDecimal reais(String valor) {
        return new BigDecimal(valor);
    }

    private static SituacaoDaFatura situacao(YearMonth fatura, LocalDate hoje, String total, boolean paga) {
        return SituacaoDaFatura.de(CICLO, fatura, hoje, reais(total), paga);
    }

    @Test
    void cadaSituacao() {
        assertThat(situacao(MARCO, HOJE, "10.00", false)).isEqualTo(SituacaoDaFatura.FUTURA);
        assertThat(situacao(FEVEREIRO, HOJE, "10.00", false)).isEqualTo(SituacaoDaFatura.ABERTA);
        assertThat(situacao(JANEIRO, HOJE, "10.00", false)).isEqualTo(SituacaoDaFatura.FECHADA);
        assertThat(situacao(DEZEMBRO, HOJE, "10.00", false)).isEqualTo(SituacaoDaFatura.ATRASADA);
        for (YearMonth mes : List.of(DEZEMBRO, JANEIRO, FEVEREIRO, MARCO)) {
            assertThat(situacao(mes, HOJE, "10.00", true)).as("%s", mes).isEqualTo(SituacaoDaFatura.PAGA);
        }
    }

    @Test
    void asViradasDoFechamentoEDoVencimento() {
        assertThat(situacao(JANEIRO, LocalDate.of(2026, 12, 27), "10.00", false)).isEqualTo(SituacaoDaFatura.ABERTA);
        // No dia do fechamento ela já não recebe compras.
        assertThat(situacao(JANEIRO, LocalDate.of(2026, 12, 28), "10.00", false)).isEqualTo(SituacaoDaFatura.FECHADA);
        // No dia do vencimento ainda dá para pagar.
        assertThat(situacao(JANEIRO, LocalDate.of(2027, 1, 5), "10.00", false)).isEqualTo(SituacaoDaFatura.FECHADA);
        assertThat(situacao(JANEIRO, LocalDate.of(2027, 1, 6), "10.00", false)).isEqualTo(SituacaoDaFatura.ATRASADA);
    }

    @Test
    void faturaVaziaOuSoComEstornoNaoAtrasa() {
        assertThat(situacao(DEZEMBRO, HOJE, "0.00", false)).isEqualTo(SituacaoDaFatura.FECHADA);
        assertThat(situacao(DEZEMBRO, HOJE, "-20.00", false)).isEqualTo(SituacaoDaFatura.FECHADA);
    }

    @Test
    void oLimiteUsadoSomaTudoQueNaoFoiPagoEAAPagarEAMaisAntiga() {
        Map<YearMonth, BigDecimal> totais = Map.of(DEZEMBRO, reais("100.00"), JANEIRO, reais("200.00"),
                FEVEREIRO, reais("50.00"), MARCO, reais("50.00"));

        FaturasDoCartao nadaPago = FaturaService.resumir(CICLO, totais, Map.of(), HOJE);
        assertThat(nadaPago.limiteUsado()).isEqualTo(reais("400.00"));
        assertThat(nadaPago.aPagar()).isEqualTo(new ResumoDaFatura("2026-12", LocalDate.of(2026, 11, 28),
                LocalDate.of(2026, 12, 5), reais("100.00"), SituacaoDaFatura.ATRASADA));
        assertThat(nadaPago.aberta()).isEqualTo(new ResumoDaFatura("2027-02", LocalDate.of(2027, 1, 28),
                LocalDate.of(2027, 2, 5), reais("50.00"), SituacaoDaFatura.ABERTA));

        FaturasDoCartao pagouDezembro = FaturaService.resumir(CICLO, totais, Map.of(DEZEMBRO, reais("100.00")), HOJE);
        assertThat(pagouDezembro.limiteUsado()).isEqualTo(reais("300.00"));
        assertThat(pagouDezembro.aPagar().mes()).isEqualTo("2027-01");
    }

    @Test
    void compraQueEntrouNumaFaturaPagaOcupaOLimiteMasEstornoNaoSobra() {
        FaturasDoCartao comCompraNova = FaturaService.resumir(CICLO, Map.of(JANEIRO, reais("130.00")),
                Map.of(JANEIRO, reais("100.00")), HOJE);
        assertThat(comCompraNova.limiteUsado()).isEqualTo(reais("30.00"));
        assertThat(comCompraNova.aPagar()).isNull();

        FaturasDoCartao comEstorno = FaturaService.resumir(CICLO,
                Map.of(JANEIRO, reais("80.00"), FEVEREIRO, reais("10.00")), Map.of(JANEIRO, reais("100.00")), HOJE);
        assertThat(comEstorno.limiteUsado()).isEqualTo(reais("10.00"));
    }

    @Test
    void cartaoSemComprasTemAAbertaZerada() {
        FaturasDoCartao vazio = FaturaService.resumir(CICLO, Map.of(), Map.of(), HOJE);

        assertThat(vazio.limiteUsado()).isEqualTo(reais("0.00"));
        assertThat(vazio.aPagar()).isNull();
        assertThat(vazio.aberta().total()).isEqualTo(reais("0.00"));
    }

    /** Às 22h de 05/01 em Brasília, em UTC já é dia 6. A fatura que vence hoje não pode aparecer atrasada. */
    @Test
    void hojeEODiaDeBrasilia() {
        UUID dono = UUID.randomUUID();
        Cartao cartao = new Cartao(dono, "Roxinho", "roxo", 28, 5, null, true);
        UUID id = UUID.randomUUID();
        ReflectionTestUtils.setField(cartao, "id", id);
        Clock noite = Clock.fixed(Instant.parse("2027-01-06T01:00:00Z"), ZoneOffset.UTC);
        FaturaService service = new FaturaService(cartoes, parcelas, pagas, usuarioAtual, noite);
        when(usuarioAtual.id()).thenReturn(dono);
        when(parcelas.somarPorFatura(dono)).thenReturn(List.of(new Total(id, "2027-01", reais("10.00"))));

        assertThat(service.resumir(cartao).aPagar().situacao()).isEqualTo(SituacaoDaFatura.FECHADA);

        when(cartoes.findByIdAndUsuarioId(id, dono)).thenReturn(Optional.of(cartao));
        assertThat(service.buscar(id, "2027-01").vencimento()).isEqualTo(LocalDate.of(2027, 1, 5));
    }

    /** O próximo vencimento sem pagamento, e os pagos adiantado depois dele (#409). */
    @Test
    void lembreteComecaNoProximoVencimentoQueNaoFoiPago() {
        UUID dono = UUID.randomUUID();
        Cartao cartao = new Cartao(dono, "Roxinho", "roxo", 10, 31, null, true);
        UUID id = UUID.randomUUID();
        ReflectionTestUtils.setField(cartao, "id", id);
        Cartao foraDasContas = new Cartao(dono, "Outro", "azul", 10, 17, null, false);
        Cartao arquivado = new Cartao(dono, "Antigo", "azul", 10, 17, null, true);
        arquivado.arquivar(true);
        FaturaService service = new FaturaService(cartoes, parcelas, pagas, usuarioAtual,
                Clock.fixed(Instant.parse("2027-01-03T12:00:00Z"), ZoneOffset.UTC));
        when(usuarioAtual.id()).thenReturn(dono);
        when(cartoes.findDaPessoa(dono)).thenReturn(List.of(cartao, foraDasContas, arquivado));
        when(pagas.findByUsuarioId(dono)).thenReturn(List.of(paga(id, JANEIRO), paga(id, MARCO)));

        assertThat(service.lembretes()).containsExactly(new LembreteDaFatura(id, "Roxinho", 31,
                LocalDate.of(2027, 2, 28), List.of(LocalDate.of(2027, 3, 31))));
    }

    private static CartaoFaturaPaga paga(UUID cartao, YearMonth mes) {
        CartaoFaturaPaga paga = new CartaoFaturaPaga();
        ReflectionTestUtils.setField(paga, "cartaoId", cartao);
        ReflectionTestUtils.setField(paga, "mesDaFatura", mes.atDay(1));
        ReflectionTestUtils.setField(paga, "pagaEm", HOJE);
        return paga;
    }

    private record Total(UUID getCartaoId, String getMes, BigDecimal getTotal)
            implements CartaoLancamentoRepository.TotalDaFatura {
    }
}
