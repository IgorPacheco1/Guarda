package io.github.igorpacheco1.guarda.conta;

import io.github.igorpacheco1.guarda.cartao.FaturaService;
import io.github.igorpacheco1.guarda.cartao.LembreteDaFatura;
import io.github.igorpacheco1.guarda.categoria.Categoria;
import io.github.igorpacheco1.guarda.categoria.TipoCategoria;
import io.github.igorpacheco1.guarda.shared.CampoInvalidoException;
import io.github.igorpacheco1.guarda.shared.ErroDeCampo;
import io.github.igorpacheco1.guarda.usuario.UsuarioAtual;
import org.assertj.core.api.InstanceOfAssertFactories;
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
import java.util.ArrayList;
import java.util.EnumSet;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.lenient;

/**
 * As regras do {@link CalendarioDasContasService} (#304), sem Spring e sem banco. Hoje é 07/12/2026
 * (relógio parado). O formato do arquivo é conferido pelo {@link LeitorDeIcs}.
 */
@ExtendWith(MockitoExtension.class)
class CalendarioDasContasServiceTests {

    private static final UUID DONO = UUID.fromString("00000000-0000-0000-0000-0000000000aa");
    private static final LocalDate HOJE = LocalDate.of(2026, 12, 7);

    @Mock
    private ContaRepository contas;

    @Mock
    private ContaPagamentoRepository pagamentos;

    @Mock
    private FaturaService faturas;

    @Mock
    private UsuarioAtual usuarioAtual;

    private CalendarioDasContasService service;

    private Categoria moradia;
    private Categoria salario;
    private final List<Conta> daPessoa = new ArrayList<>();
    private final List<ContaPagamento> pagos = new ArrayList<>();

    @BeforeEach
    void preparar() {
        Clock hoje = Clock.fixed(Instant.parse("2026-12-07T12:00:00Z"), ZoneOffset.UTC);
        service = new CalendarioDasContasService(contas, pagamentos, faturas, usuarioAtual, hoje);
        lenient().when(usuarioAtual.id()).thenReturn(DONO);
        lenient().when(contas.findDaPessoa(DONO)).thenReturn(daPessoa);
        lenient().when(pagamentos.findByUsuarioIdAndContaIdIn(eq(DONO), anyCollection())).thenReturn(pagos);
        moradia = new Categoria("Moradia", TipoCategoria.DESPESA, null);
        salario = new Categoria("Salário", TipoCategoria.RECEITA, null);
    }

    private Conta conta(String descricao, String valor, Categoria categoria, LocalDate primeiro,
                        Repeticao repeticao, Integer parcelas) {
        Conta conta = new Conta(DONO, categoria, descricao, new BigDecimal(valor), primeiro, repeticao, parcelas, null);
        ReflectionTestUtils.setField(conta, "id", UUID.randomUUID());
        daPessoa.add(conta);
        return conta;
    }

    private Conta contaPorMeses(LocalDate primeiro, int meses) {
        Conta conta = new Conta(DONO, moradia, "Academia", new BigDecimal("99.90"), primeiro, Repeticao.MENSAL, null, meses);
        ReflectionTestUtils.setField(conta, "id", UUID.randomUUID());
        daPessoa.add(conta);
        return conta;
    }

    private void pago(Conta conta, LocalDate vencimento) {
        pagos.add(new ContaPagamento(DONO, conta.getId(), vencimento, UUID.randomUUID()));
    }

    private static OpcoesDoCalendario todas() {
        return new OpcoesDoCalendario(EnumSet.allOf(TipoDeConta.class), true, true, null);
    }

    private List<List<String>> eventos(OpcoesDoCalendario opcoes) {
        return LeitorDeIcs.eventos(service.gerar(opcoes));
    }

    // ---------------------------------------------------------------- quais contas entram

    /** Às 22h de Brasília já é amanhã em UTC: a conta de hoje ainda entra no arquivo (#413). */
    @Test
    void deNoiteAContaDeHojeAindaEntra() {
        Clock noite = Clock.fixed(Instant.parse("2026-12-08T01:00:00Z"), ZoneOffset.UTC);
        service = new CalendarioDasContasService(contas, pagamentos, faturas, usuarioAtual, noite);
        conta("Internet", "99.90", moradia, LocalDate.of(2026, 12, 7), Repeticao.NAO_REPETE, null);

        assertThat(eventos(todas())).hasSize(1);
    }

    @Test
    void mensalComecaNoProximoVencimentoEmAbertoComTituloAvisoEUid() {
        Conta internet = conta("Internet", "99.90", moradia, LocalDate.of(2026, 11, 10), Repeticao.MENSAL, null);

        List<String> evento = eventos(todas()).getFirst();

        assertThat(evento).contains(
                "UID:conta-" + internet.getId() + "@guarda",
                "DTSTART;VALUE=DATE:20261210",
                "RRULE:FREQ=MONTHLY",
                "SUMMARY:Pagar Internet · R$ 99\\,90",
                "DESCRIPTION:Categoria: Moradia",
                "TRIGGER;RELATED=START:-PT15H");
    }

    @Test
    void vencimentoPagoAdiantadoPulaOuViraExcecao() {
        Conta internet = conta("Internet", "99.90", moradia, LocalDate.of(2026, 12, 10), Repeticao.MENSAL, null);
        pago(internet, LocalDate.of(2026, 12, 10));
        pago(internet, LocalDate.of(2027, 2, 10));

        List<String> evento = eventos(todas()).getFirst();

        assertThat(evento).contains("DTSTART;VALUE=DATE:20270110", "EXDATE;VALUE=DATE:20270210");
        assertThat(evento).noneMatch(l -> l.contains("20261210") && l.startsWith("EXDATE"));
    }

    @Test
    void parceladaContaSoAsParcelasQueFaltam() {
        conta("Carro", "310.00", moradia, LocalDate.of(2026, 10, 20), Repeticao.PARCELADA, 10);

        List<String> evento = eventos(todas()).getFirst();

        // Outubro e novembro já passaram: faltam da 3ª (20/12) à 10ª.
        assertThat(evento).contains("DTSTART;VALUE=DATE:20261220", "RRULE:FREQ=MONTHLY;COUNT=8",
                "DESCRIPTION:Categoria: Moradia\\nParcelas 3 a 10 de 10");
    }

    @Test
    void ultimaParcelaTemDescricaoPropria() {
        conta("Carro", "310.00", moradia, LocalDate.of(2026, 11, 20), Repeticao.PARCELADA, 2);

        assertThat(eventos(todas()).getFirst()).contains("RRULE:FREQ=MONTHLY;COUNT=1",
                "DESCRIPTION:Categoria: Moradia\\nÚltima parcela (2 de 2)");
    }

    @Test
    void todoMesComFimContaSoOsMesesQueFaltam() {
        contaPorMeses(LocalDate.of(2026, 10, 31), 12);

        // Outubro e novembro já passaram: faltam do 3º (31/12) ao 12º.
        assertThat(eventos(todas()).getFirst()).contains("DTSTART;VALUE=DATE:20261231",
                "RRULE:FREQ=MONTHLY;BYMONTHDAY=-1;COUNT=10", "DESCRIPTION:Categoria: Moradia\\nMeses 3 a 12 de 12");
    }

    @Test
    void ultimoMesTemDescricaoPropriaEAContaAcabadaNaoEntra() {
        contaPorMeses(LocalDate.of(2026, 11, 20), 2);
        contaPorMeses(LocalDate.of(2026, 10, 1), 3);

        assertThat(eventos(todas())).singleElement().asInstanceOf(InstanceOfAssertFactories.LIST)
                .contains("RRULE:FREQ=MONTHLY;COUNT=1", "DESCRIPTION:Categoria: Moradia\\nÚltimo mês (2 de 2)");
    }

    @Test
    void contaSemNadaEmAbertoDaquiParaFrenteNaoEntra() {
        conta("IPTU velho", "500.00", moradia, LocalDate.of(2026, 12, 1), Repeticao.NAO_REPETE, null);
        Conta ja = conta("Seguro", "800.00", moradia, LocalDate.of(2026, 12, 20), Repeticao.NAO_REPETE, null);
        pago(ja, LocalDate.of(2026, 12, 20));
        conta("Curso", "100.00", moradia, LocalDate.of(2026, 10, 1), Repeticao.PARCELADA, 2);

        assertThat(eventos(todas())).isEmpty();
    }

    @Test
    void naoRepeteNoFuturoEhUmDiaSo() {
        conta("IPVA", "1500.00", moradia, LocalDate.of(2027, 1, 15), Repeticao.NAO_REPETE, null);

        List<String> evento = eventos(todas()).getFirst();

        assertThat(evento).contains("DTSTART;VALUE=DATE:20270115");
        assertThat(evento).noneMatch(l -> l.startsWith("RRULE") || l.startsWith("EXDATE"));
    }

    @Test
    void contaDeHojeEntra() {
        conta("Água", "80.00", moradia, HOJE, Repeticao.NAO_REPETE, null);

        assertThat(eventos(todas()).getFirst()).contains("DTSTART;VALUE=DATE:20261207");
    }

    // ---------------------------------------------------------------- faturas do cartão (#409)

    @Test
    void cartaoEUmEventoMensalNoVencimentoDaFaturaSemOValor() {
        UUID cartao = UUID.randomUUID();
        lenient().when(faturas.lembretes()).thenReturn(List.of(new LembreteDaFatura(cartao, "Roxinho", 31,
                LocalDate.of(2027, 2, 28), List.of(LocalDate.of(2027, 3, 31)))));

        assertThat(eventos(todas())).singleElement().satisfies(evento -> {
            assertThat(evento).contains(
                    "UID:cartao-" + cartao + "@guarda",
                    "DTSTART;VALUE=DATE:20270228",
                    // O dia vem do cartão (31), e não de fevereiro, que só tem 28.
                    "RRULE:FREQ=MONTHLY;BYMONTHDAY=-1",
                    "EXDATE;VALUE=DATE:20270331",
                    "SUMMARY:Pagar fatura Roxinho",
                    "TRIGGER;RELATED=START:-PT15H");
            assertThat(evento).noneMatch(l -> l.contains("R$"));
        });
        assertThat(eventos(new OpcoesDoCalendario(EnumSet.of(TipoDeConta.RECEBER), true, true, null))).isEmpty();
    }

    // ---------------------------------------------------------------- opções

    @Test
    void soAsContasDoTipoEscolhido() {
        conta("Internet", "99.90", moradia, LocalDate.of(2026, 12, 10), Repeticao.MENSAL, null);
        conta("Salário", "4800.00", salario, LocalDate.of(2026, 12, 5), Repeticao.MENSAL, null);

        assertThat(eventos(new OpcoesDoCalendario(EnumSet.of(TipoDeConta.RECEBER), true, true, null)))
                .singleElement().satisfies(e -> assertThat(e).contains("SUMMARY:Receber Salário · R$ 4.800\\,00"));
        assertThat(eventos(new OpcoesDoCalendario(EnumSet.of(TipoDeConta.PAGAR), true, true, null)))
                .singleElement().satisfies(e -> assertThat(e).contains("SUMMARY:Pagar Internet · R$ 99\\,90"));
        assertThat(eventos(todas())).hasSize(2);
    }

    @Test
    void semValorNoTituloESemDetalhes() {
        conta("Internet", "99.90", moradia, LocalDate.of(2026, 12, 10), Repeticao.MENSAL, null);

        List<String> evento = eventos(new OpcoesDoCalendario(EnumSet.allOf(TipoDeConta.class), false, false, null)).getFirst();

        assertThat(evento).contains("SUMMARY:Pagar Internet");
        assertThat(evento).noneMatch(l -> l.contains("R$"));
        assertThat(evento.stream().filter(l -> l.startsWith("DESCRIPTION:"))).containsExactly("DESCRIPTION:Pagar Internet");
    }

    @Test
    void ordenaPeloInicio() {
        conta("Internet", "99.90", moradia, LocalDate.of(2026, 12, 10), Repeticao.MENSAL, null);
        conta("Aluguel", "1200.00", moradia, LocalDate.of(2026, 12, 8), Repeticao.MENSAL, null);

        assertThat(eventos(todas())).extracting(e -> LeitorDeIcs.valor(e, "DTSTART;VALUE=DATE"))
                .containsExactly("20261208", "20261210");
    }

    @Test
    void nomeDoCalendario() {
        assertThat(LeitorDeIcs.linhas(service.gerar(todas()))).contains("X-WR-CALNAME:Guardá — Contas");
        assertThat(CalendarioDasContasService.validarNome("  ")).isEqualTo("Guardá — Contas");
        assertThat(CalendarioDasContasService.validarNome(" Casa\r\nBEGIN:VEVENT ")).isEqualTo("CasaBEGIN:VEVENT");
        assertThat(CalendarioDasContasService.validarNome("é".repeat(60))).hasSize(60);
        assertThatThrownBy(() -> CalendarioDasContasService.validarNome("a".repeat(61)))
                .satisfies(erro -> assertThat(campoDoErro(erro)).isEqualTo("nome"));
    }

    // ---------------------------------------------------------------- a repetição

    @Test
    void regraSegueOUltimoDiaDoMesComoOsVencimentos() {
        assertThat(CalendarioDasContasService.regra(Repeticao.MENSAL, LocalDate.of(2026, 1, 15), null)).isEqualTo("FREQ=MONTHLY");
        assertThat(CalendarioDasContasService.regra(Repeticao.MENSAL, LocalDate.of(2026, 1, 28), null)).isEqualTo("FREQ=MONTHLY");
        assertThat(CalendarioDasContasService.regra(Repeticao.MENSAL, LocalDate.of(2026, 1, 29), null))
                .isEqualTo("FREQ=MONTHLY;BYMONTHDAY=28,29;BYSETPOS=-1");
        assertThat(CalendarioDasContasService.regra(Repeticao.MENSAL, LocalDate.of(2026, 1, 30), null))
                .isEqualTo("FREQ=MONTHLY;BYMONTHDAY=28,29,30;BYSETPOS=-1");
        assertThat(CalendarioDasContasService.regra(Repeticao.PARCELADA, LocalDate.of(2026, 1, 31), 4))
                .isEqualTo("FREQ=MONTHLY;BYMONTHDAY=-1;COUNT=4");
        assertThat(CalendarioDasContasService.regra(Repeticao.ANUAL, LocalDate.of(2026, 3, 31), null)).isEqualTo("FREQ=YEARLY");
        assertThat(CalendarioDasContasService.regra(Repeticao.ANUAL, LocalDate.of(2028, 2, 29), null))
                .isEqualTo("FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=-1");
        assertThat(CalendarioDasContasService.regra(Repeticao.NAO_REPETE, HOJE, null)).isNull();
    }

    @Test
    void dinheiroNoFormatoBrasileiro() {
        assertThat(CalendarioDasContasService.dinheiro(new BigDecimal("1234567.5"))).isEqualTo("R$ 1.234.567,50");
        assertThat(CalendarioDasContasService.dinheiro(new BigDecimal("0.99"))).isEqualTo("R$ 0,99");
    }

    @SuppressWarnings("unchecked")
    private static String campoDoErro(Throwable erro) {
        List<ErroDeCampo> erros = (List<ErroDeCampo>) ((CampoInvalidoException) erro).getBody().getProperties().get("erros");
        return erros.getFirst().campo();
    }
}
