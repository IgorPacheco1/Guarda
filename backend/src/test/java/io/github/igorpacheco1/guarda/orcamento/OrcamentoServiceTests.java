package io.github.igorpacheco1.guarda.orcamento;

import io.github.igorpacheco1.guarda.categoria.Categoria;
import io.github.igorpacheco1.guarda.categoria.CategoriaNaoEncontradaException;
import io.github.igorpacheco1.guarda.categoria.CategoriaRepository;
import io.github.igorpacheco1.guarda.categoria.TipoCategoria;
import io.github.igorpacheco1.guarda.orcamento.dto.OrcamentoResponse;
import io.github.igorpacheco1.guarda.orcamento.dto.OrcamentoResponse.CategoriaNoOrcamento;
import io.github.igorpacheco1.guarda.shared.CampoInvalidoException;
import io.github.igorpacheco1.guarda.transacao.TotalDaCategoria;
import io.github.igorpacheco1.guarda.transacao.TransacaoRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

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
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** As contas e as regras do orçamento (#439, ADR-0046), sem Spring e sem banco. */
@ExtendWith(MockitoExtension.class)
class OrcamentoServiceTests {

    private static final UUID PESSOA = UUID.randomUUID();
    private static final UUID MERCADO = UUID.randomUUID();
    private static final UUID LAZER = UUID.randomUUID();
    private static final UUID TRANSPORTE = UUID.randomUUID();
    private static final LocalDate JANEIRO = LocalDate.of(2027, 1, 1);

    @Mock
    private OrcamentoLimiteRepository limites;

    @Mock
    private TransacaoRepository transacoes;

    @Mock
    private CategoriaRepository categorias;

    private OrcamentoService service;

    /** O que a consulta do limite devolve. Um record com os métodos "get" da interface. */
    private record Limite(UUID getId, String getNome, String getIcone, String getCor, BigDecimal getLimite)
            implements LimiteEmVigor {
    }

    private record Gasto(UUID getId, String getNome, String getTipo, String getIcone, String getCor,
                         BigDecimal getTotal, Long getQuantidade) implements TotalDaCategoria {
    }

    private static Limite limite(UUID categoria, String nome, String valor) {
        return new Limite(categoria, nome, "shopping-cart", "verde", new BigDecimal(valor));
    }

    private static Gasto gasto(UUID categoria, String total) {
        return new Gasto(categoria, "x", "DESPESA", "shopping-cart", "verde", new BigDecimal(total), 1L);
    }

    private OrcamentoService em(String instante) {
        return new OrcamentoService(limites, transacoes, categorias, () -> PESSOA,
                Clock.fixed(Instant.parse(instante), ZoneOffset.UTC));
    }

    @BeforeEach
    void hojeE20DeJaneiro() {
        service = em("2027-01-20T12:00:00Z");
        lenient().when(categorias.findVisivelPorId(MERCADO, PESSOA))
                .thenReturn(Optional.of(new Categoria("Mercado", TipoCategoria.DESPESA, null)));
    }

    @Test
    void cadaCategoriaTemOGastoOQueRestaEASituacao_DaMaisComprometidaParaAMenos() {
        when(limites.emVigor(PESSOA, JANEIRO)).thenReturn(List.of(
                limite(TRANSPORTE, "Transporte", "400.00"), limite(MERCADO, "Mercado", "600.00"),
                limite(LAZER, "Lazer", "150.00")));
        when(transacoes.somarPorCategoria(PESSOA, JANEIRO, LocalDate.of(2027, 1, 31))).thenReturn(List.of(
                gasto(MERCADO, "498.00"), gasto(LAZER, "180.00"), gasto(UUID.randomUUID(), "1000.00")));

        OrcamentoResponse orcamento = service.buscar("2027-01");

        assertThat(orcamento.mes()).isEqualTo("2027-01");
        assertThat(orcamento.categorias()).extracting(CategoriaNoOrcamento::nome)
                .containsExactly("Lazer", "Mercado", "Transporte");
        assertThat(orcamento.categorias()).extracting(CategoriaNoOrcamento::situacao).containsExactly(
                SituacaoDoLimite.PASSOU, SituacaoDoLimite.PERTO_DO_LIMITE, SituacaoDoLimite.DENTRO);
        assertThat(orcamento.categorias()).extracting(CategoriaNoOrcamento::resta)
                .usingElementComparator(BigDecimal::compareTo)
                .containsExactly(new BigDecimal("-30"), new BigDecimal("102"), new BigDecimal("400"));
        // A categoria sem limite (os R$ 1.000,00) não entra no total.
        assertThat(orcamento.limite()).isEqualByComparingTo("1150.00");
        assertThat(orcamento.gasto()).isEqualByComparingTo("678.00");
        assertThat(orcamento.resta()).isEqualByComparingTo("472.00");
        assertThat(orcamento.percentual()).isEqualByComparingTo("58.9");
    }

    @Test
    void semNenhumLimiteVemTudoZero() {
        when(limites.emVigor(PESSOA, JANEIRO)).thenReturn(List.of());
        when(transacoes.somarPorCategoria(any(), any(), any())).thenReturn(List.of(gasto(MERCADO, "498.00")));

        OrcamentoResponse orcamento = service.buscar("2027-01");

        assertThat(orcamento.categorias()).isEmpty();
        assertThat(orcamento.limite()).isEqualByComparingTo("0");
        assertThat(orcamento.gasto()).isEqualByComparingTo("0");
        assertThat(orcamento.percentual()).isEqualByComparingTo("0");
    }

    @ParameterizedTest
    @CsvSource({
            "0.00,    DENTRO,          0.0",
            "79.99,   DENTRO,          79.9",
            "80.00,   PERTO_DO_LIMITE, 80.0",
            "99.99,   PERTO_DO_LIMITE, 99.9",
            "100.00,  PERTO_DO_LIMITE, 100.0",
            "100.01,  PASSOU,          100.0",
            "250.00,  PASSOU,          250.0"})
    void asViradasDaSituacao(String gasto, SituacaoDoLimite situacao, String percentual) {
        when(limites.emVigor(PESSOA, JANEIRO)).thenReturn(List.of(limite(MERCADO, "Mercado", "100.00")));
        when(transacoes.somarPorCategoria(any(), any(), any())).thenReturn(List.of(gasto(MERCADO, gasto)));

        CategoriaNoOrcamento mercado = service.buscar("2027-01").categorias().getFirst();

        assertThat(mercado.situacao()).isEqualTo(situacao);
        assertThat(mercado.percentual()).isEqualByComparingTo(percentual);
    }

    @Test
    void definirGravaNoPrimeiroDiaDoMes() {
        service.definir("2027-03", MERCADO, new BigDecimal("600.00"));

        verify(limites).definir(PESSOA, MERCADO, LocalDate.of(2027, 3, 1), new BigDecimal("600.00"));
    }

    @Test
    void recusaLimiteEmCategoriaDeReceitaEExplica() {
        UUID salario = UUID.randomUUID();
        when(categorias.findVisivelPorId(salario, PESSOA))
                .thenReturn(Optional.of(new Categoria("Salário", TipoCategoria.RECEITA, null)));

        assertThatThrownBy(() -> service.definir("2027-01", salario, BigDecimal.TEN))
                .isInstanceOfSatisfying(CampoInvalidoException.class, erro -> assertThat(
                        erro.getBody().getProperties().get("erros").toString()).contains("categoriaId", "despesa"));
        verify(limites, never()).definir(any(), any(), any(), any());
    }

    @Test
    void categoriaQueAPessoaNaoEnxergaDa404() {
        UUID deOutraPessoa = UUID.randomUUID();
        when(categorias.findVisivelPorId(deOutraPessoa, PESSOA)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.definir("2027-01", deOutraPessoa, BigDecimal.TEN))
                .isInstanceOf(CategoriaNaoEncontradaException.class);
        assertThatThrownBy(() -> service.tirar("2027-01", deOutraPessoa))
                .isInstanceOf(CategoriaNaoEncontradaException.class);
    }

    /** Mês que já passou, longe demais ou fora do formato. */
    @ParameterizedTest
    @ValueSource(strings = {"2026-12", "2028-02", "2027-13", "2027-1", "janeiro"})
    void recusaMesDeInicioInvalido(String mes) {
        assertThatThrownBy(() -> service.definir(mes, MERCADO, BigDecimal.TEN))
                .isInstanceOf(CampoInvalidoException.class);
        assertThatThrownBy(() -> service.tirar(mes, MERCADO)).isInstanceOf(CampoInvalidoException.class);
        verify(limites, never()).definir(any(), any(), any(), any());
        verify(limites, never()).tirar(any(), any(), any());
    }

    /** Às 22h do dia 31 em Brasília, em UTC já é fevereiro. O mês da pessoa ainda é janeiro. */
    @Test
    void oMesAtualEODeBrasilia() {
        OrcamentoService noite = em("2027-02-01T01:00:00Z");

        noite.definir("2027-01", MERCADO, BigDecimal.TEN);

        verify(limites).definir(PESSOA, MERCADO, JANEIRO, BigDecimal.TEN);
    }

    @Test
    void tirarOLimiteDeQuemNaoTemDa404() {
        when(limites.emVigor(PESSOA, JANEIRO)).thenReturn(List.of(limite(LAZER, "Lazer", "150.00")));

        assertThatThrownBy(() -> service.tirar("2027-01", MERCADO)).isInstanceOf(SemLimiteException.class);
        verify(limites, never()).tirar(any(), any(), any());
    }
}
