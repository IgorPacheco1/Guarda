package io.github.igorpacheco1.guarda.meta;

import io.github.igorpacheco1.guarda.meta.dto.MetaRequest;
import io.github.igorpacheco1.guarda.meta.dto.MetaResponse;
import io.github.igorpacheco1.guarda.meta.dto.MovimentoRequest;
import io.github.igorpacheco1.guarda.shared.CampoInvalidoException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.ZoneOffset;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** As regras das metas que dependem do dia e do total (#443), sem Spring e sem banco. */
@ExtendWith(MockitoExtension.class)
class MetaServiceTests {

    private static final UUID PESSOA = UUID.randomUUID();
    private static final UUID META = UUID.randomUUID();
    private static final BigDecimal CEM = new BigDecimal("100.00");

    @Mock
    private MetaRepository metas;

    @Mock
    private MetaMovimentoRepository movimentos;

    private MetaService service;

    private MetaService em(String instante) {
        return new MetaService(metas, movimentos, () -> PESSOA, Clock.fixed(Instant.parse(instante), ZoneOffset.UTC));
    }

    private static MetaRequest pedido(String prazo) {
        return new MetaRequest("  Viagem  ", new BigDecimal("3000.00"), null, null, prazo);
    }

    private static MovimentoRequest retirar(BigDecimal valor, LocalDate data) {
        return new MovimentoRequest(UUID.randomUUID(), TipoDeMovimento.RETIRAR, valor, data);
    }

    @BeforeEach
    void hojeE20DeJaneiro() {
        service = em("2027-01-20T12:00:00Z");
        lenient().when(metas.save(any())).thenAnswer(chamada -> chamada.getArgument(0));
        lenient().when(movimentos.somarDaMeta(any(), any())).thenReturn(CEM);
    }

    @Test
    void criarSoComNomeEValorUsaAAparenciaPadrao() {
        MetaResponse criada = service.criar(pedido(null));

        assertThat(criada.nome()).isEqualTo("Viagem");
        assertThat(criada.icone()).isEqualTo("piggy-bank");
        assertThat(criada.cor()).isEqualTo("azul");
        assertThat(criada.prazo()).isNull();
        assertThat(criada.guardado()).isEqualByComparingTo("0");
    }

    @Test
    void recusaPrazoQueJaPassou_MasAceitaOMesAtual() {
        assertThatThrownBy(() -> service.criar(pedido("2026-12"))).isInstanceOf(CampoInvalidoException.class);

        assertThat(service.criar(pedido("2027-01")).porMes()).isEqualByComparingTo("3000.00");
    }

    /** Às 22h do dia 31 em Brasília, em UTC já é fevereiro. */
    @Test
    void oMesAtualEOdeBrasilia() {
        assertThat(em("2027-02-01T01:00:00Z").criar(pedido("2027-01")).prazo()).isEqualTo("2027-01");
    }

    @Test
    void metaComOPrazoVencidoAindaPodeMudarDeNome() {
        Meta vencida = new Meta(PESSOA, "Antiga", CEM, "plane", "azul", YearMonth.of(2026, 10));
        when(metas.findByIdAndUsuarioId(META, PESSOA)).thenReturn(Optional.of(vencida));

        assertThat(service.atualizar(META, pedido("2026-10")).nome()).isEqualTo("Viagem");
        assertThatThrownBy(() -> service.atualizar(META, pedido("2026-11")))
                .isInstanceOf(CampoInvalidoException.class);
    }

    @Test
    void retirarMaisDoQueTemERecusadoSemGravar() {
        when(metas.travar(META, PESSOA))
                .thenReturn(Optional.of(new Meta(PESSOA, "Viagem", CEM, "plane", "azul", null)));
        when(movimentos.findByIdAndUsuarioId(any(), any())).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.movimentar(META, retirar(new BigDecimal("100.01"), LocalDate.of(2027, 1, 20))))
                .isInstanceOf(CampoInvalidoException.class);
        verify(movimentos, never()).inserirSeNaoExistir(any(), any(), any(), any(), any(), any());
    }

    @Test
    void recusaDataNoFuturoOuImpossivelDeTaoAntiga() {
        for (LocalDate data : new LocalDate[]{LocalDate.of(2027, 1, 21), LocalDate.of(1999, 12, 31)}) {
            assertThatThrownBy(() -> service.movimentar(META, retirar(BigDecimal.TEN, data)))
                    .as("%s", data)
                    .isInstanceOf(CampoInvalidoException.class);
        }
        verify(metas, never()).travar(any(), any());
    }
}
