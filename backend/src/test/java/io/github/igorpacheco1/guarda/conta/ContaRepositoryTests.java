package io.github.igorpacheco1.guarda.conta;

import io.github.igorpacheco1.guarda.PessoaNoBanco;
import io.github.igorpacheco1.guarda.TestcontainersConfiguration;
import io.github.igorpacheco1.guarda.UsuarioDeTeste;
import io.github.igorpacheco1.guarda.UsuarioDeTesteNoBanco;
import io.github.igorpacheco1.guarda.categoria.Categoria;
import io.github.igorpacheco1.guarda.categoria.CategoriaRepository;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * As entidades e os repositórios das contas (#301) num PostgreSQL real: o mapeamento bate com a V12
 * (o Hibernate confere o schema ao subir, com {@code ddl-auto: validate}) e as consultas filtram pela
 * dona.
 *
 * <p>Como nos outros testes de banco, o teste começa logado como o usuário de teste
 * ({@link PessoaNoBanco}), por causa do RLS, e o {@code @Transactional} desfaz tudo no fim.
 */
@Import({TestcontainersConfiguration.class, UsuarioDeTesteNoBanco.class})
@SpringBootTest
@ActiveProfiles("test")
@Transactional
class ContaRepositoryTests {

    private static final UUID DONO = UsuarioDeTeste.ID;

    @Autowired
    private ContaRepository contas;

    @Autowired
    private ContaPagamentoRepository pagamentos;

    @Autowired
    private CategoriaRepository categorias;

    @Autowired
    private JdbcTemplate jdbc;

    @Autowired
    private EntityManager entityManager;

    private Categoria moradia;

    @BeforeEach
    void entrarComoODono() {
        PessoaNoBanco.definir(jdbc, DONO);
        moradia = categorias.findVisiveis(DONO).stream()
                .filter(c -> c.getNome().equals("Moradia")).findFirst().orElseThrow();
    }

    @Test
    void salvaELeDeVoltaUmaContaParcelada() {
        Conta salva = contas.saveAndFlush(new Conta(DONO, moradia, "Reforma", new BigDecimal("310.00"),
                LocalDate.of(2026, 10, 20), Repeticao.PARCELADA, 10, null));
        // Esquece o que está na memória: a leitura abaixo vem do banco de verdade.
        entityManager.clear();

        Conta lida = contas.findByIdAndUsuarioId(salva.getId(), DONO).orElseThrow();

        assertThat(lida.getDescricao()).isEqualTo("Reforma");
        assertThat(lida.getValor()).isEqualByComparingTo("310.00");
        assertThat(lida.getPrimeiroVencimento()).isEqualTo(LocalDate.of(2026, 10, 20));
        assertThat(lida.getRepeticao()).isEqualTo(Repeticao.PARCELADA);
        assertThat(lida.getParcelas()).isEqualTo(10);
        assertThat(lida.getCategoria().getNome()).isEqualTo("Moradia");
        assertThat(lida.getCriadoEm()).isNotNull();
        assertThat(jdbc.queryForObject("SELECT repeticao FROM conta WHERE id = ?", String.class, salva.getId()))
                .as("grava o nome do enum, e não a posição")
                .isEqualTo("PARCELADA");
    }

    @Test
    void atualizarTrocaOsDadosEditaveis() {
        Conta conta = contas.saveAndFlush(new Conta(DONO, moradia, "Aluguel", new BigDecimal("1200.00"),
                LocalDate.of(2026, 12, 5), Repeticao.MENSAL, null, null));

        conta.atualizar(moradia, "Aluguel novo", new BigDecimal("1350.00"), LocalDate.of(2027, 1, 5),
                Repeticao.ANUAL, null, null);
        contas.saveAndFlush(conta);
        entityManager.clear();

        Conta lida = contas.findByIdAndUsuarioId(conta.getId(), DONO).orElseThrow();
        assertThat(lida.getDescricao()).isEqualTo("Aluguel novo");
        assertThat(lida.getValor()).isEqualByComparingTo("1350.00");
        assertThat(lida.getRepeticao()).isEqualTo(Repeticao.ANUAL);
        assertThat(lida.getParcelas()).isNull();
    }

    @Test
    void listaAsContasDaPessoaPeloPrimeiroVencimentoENaoAsDeOutra() {
        // saveAndFlush: grava agora, ainda como a dona. Um save sem flush só iria para o banco depois
        // de trocar a pessoa logada, e o RLS recusaria a linha.
        contas.saveAndFlush(new Conta(DONO, moradia, "Internet", new BigDecimal("99.90"),
                LocalDate.of(2026, 12, 7), Repeticao.MENSAL, null, null));
        contas.saveAndFlush(new Conta(DONO, moradia, "Aluguel", new BigDecimal("1200.00"),
                LocalDate.of(2026, 12, 5), Repeticao.MENSAL, null, null));
        UUID outra = criarUsuario("outra.conta@email.com");
        PessoaNoBanco.definir(jdbc, outra);
        Conta daOutra = contas.saveAndFlush(new Conta(outra, moradia, "Da outra", BigDecimal.TEN,
                LocalDate.of(2026, 12, 1), Repeticao.NAO_REPETE, null, null));
        PessoaNoBanco.definir(jdbc, DONO);
        entityManager.clear();

        List<Conta> daPessoa = contas.findDaPessoa(DONO);

        assertThat(daPessoa).extracting(Conta::getDescricao).containsExactly("Aluguel", "Internet");
        assertThat(contas.findByIdAndUsuarioId(daOutra.getId(), DONO)).isEmpty();
    }

    @Test
    void guardaEAchaOPagamentoDeUmVencimento() {
        Conta conta = contas.saveAndFlush(new Conta(DONO, moradia, "Aluguel", new BigDecimal("1200.00"),
                LocalDate.of(2026, 12, 5), Repeticao.MENSAL, null, null));
        UUID lancamento = jdbc.queryForObject("""
                INSERT INTO transacao (usuario_id, categoria_id, valor, data, descricao)
                VALUES (?, ?, 1200.00, DATE '2026-12-06', 'Aluguel') RETURNING id
                """, UUID.class, DONO, moradia.getId());

        pagamentos.saveAndFlush(new ContaPagamento(DONO, conta.getId(), LocalDate.of(2026, 12, 5), lancamento));
        entityManager.clear();

        assertThat(pagamentos.findByUsuarioIdAndContaIdIn(DONO, List.of(conta.getId())))
                .singleElement()
                .satisfies(p -> {
                    assertThat(p.getVencimento()).isEqualTo(LocalDate.of(2026, 12, 5));
                    assertThat(p.getTransacaoId()).isEqualTo(lancamento);
                });
        assertThat(pagamentos.findByUsuarioIdAndContaIdAndVencimento(DONO, conta.getId(), LocalDate.of(2026, 12, 5)))
                .isPresent();
        assertThat(pagamentos.findByUsuarioIdAndContaIdAndVencimento(DONO, conta.getId(), LocalDate.of(2027, 1, 5)))
                .isEmpty();
    }

    private UUID criarUsuario(String email) {
        return jdbc.queryForObject(
                "INSERT INTO usuario (email, senha_hash) VALUES (?, '!sem-login') RETURNING id", UUID.class, email);
    }
}
