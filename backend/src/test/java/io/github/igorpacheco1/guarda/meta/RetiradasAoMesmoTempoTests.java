package io.github.igorpacheco1.guarda.meta;

import io.github.igorpacheco1.guarda.ComoUsuarioDeTeste;
import io.github.igorpacheco1.guarda.TestcontainersConfiguration;
import io.github.igorpacheco1.guarda.UsuarioDeTesteNoBanco;
import io.github.igorpacheco1.guarda.meta.dto.MetaRequest;
import io.github.igorpacheco1.guarda.meta.dto.MovimentoRequest;
import io.github.igorpacheco1.guarda.shared.CampoInvalidoException;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.RepeatedTest;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.security.concurrent.DelegatingSecurityContextCallable;
import org.springframework.test.context.ActiveProfiles;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Duas retiradas ao mesmo tempo (#443): há R$ 100,00 na meta, e cada uma pede R$ 80,00. Só uma pode passar.
 *
 * <p>Este teste <b>não</b> é {@code @Transactional}: cada pedido precisa da própria transação e da própria
 * conexão, como no servidor, para um esperar a trava do outro. Por isso ele mesmo apaga o que criou.
 */
@ComoUsuarioDeTeste
@Import({TestcontainersConfiguration.class, UsuarioDeTesteNoBanco.class})
@SpringBootTest
@ActiveProfiles("test")
class RetiradasAoMesmoTempoTests {

    private static final LocalDate DIA = LocalDate.of(2026, 1, 10);

    @Autowired
    private MetaService service;

    private UUID meta;

    @AfterEach
    void apagarAMeta() {
        service.excluir(meta);
    }

    @RepeatedTest(5)
    void soUmaPassa() throws Exception {
        meta = service.criar(new MetaRequest("Viagem", new BigDecimal("3000.00"), null, null, null)).id();
        mover(TipoDeMovimento.GUARDAR, "100.00");

        CountDownLatch largada = new CountDownLatch(1);
        Callable<Boolean> retirada = () -> {
            largada.await();
            try {
                mover(TipoDeMovimento.RETIRAR, "80.00");
                return true;
            } catch (CampoInvalidoException recusada) {
                return false;
            }
        };
        try (ExecutorService pedidos = Executors.newFixedThreadPool(2)) {
            // O login do teste fica na linha de execução dele: o Delegating leva para as outras duas.
            List<Future<Boolean>> resultados = List.of(
                    pedidos.submit(new DelegatingSecurityContextCallable<>(retirada)),
                    pedidos.submit(new DelegatingSecurityContextCallable<>(retirada)));
            largada.countDown();

            assertThat(List.of(resultados.get(0).get(), resultados.get(1).get()))
                    .containsExactlyInAnyOrder(true, false);
        }
        assertThat(service.buscar(meta).guardado()).isEqualByComparingTo("20.00");
    }

    private void mover(TipoDeMovimento tipo, String valor) {
        service.movimentar(meta, new MovimentoRequest(UUID.randomUUID(), tipo, new BigDecimal(valor), DIA));
    }
}
