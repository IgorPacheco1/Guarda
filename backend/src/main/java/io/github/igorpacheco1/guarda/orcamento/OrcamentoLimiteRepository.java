package io.github.igorpacheco1.guarda.orcamento;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/** Acesso ao banco para os limites do orçamento. Toda consulta filtra pela dona, além do RLS (ADR-0034). */
public interface OrcamentoLimiteRepository extends JpaRepository<OrcamentoLimite, UUID> {

    /**
     * Os limites que valem no mês: para cada categoria, a linha mais recente que começou até ele (ADR-0046).
     *
     * <p>{@code DISTINCT ON} é um recurso do PostgreSQL: fica só a primeira linha de cada categoria, e o
     * {@code ORDER BY} faz a primeira ser a mais recente. O filtro do valor nulo ("sem limite") fica do lado
     * de fora: dentro, ele faria um limite já tirado voltar a valer.
     */
    @Query(value = """
            SELECT c.id AS id, c.nome AS nome, c.icone AS icone, c.cor AS cor, l.valor AS limite
            FROM (SELECT DISTINCT ON (categoria_id) categoria_id, valor
                  FROM orcamento_limite
                  WHERE usuario_id = :usuarioId AND mes_inicio <= :mes
                  ORDER BY categoria_id, mes_inicio DESC) l
            JOIN categoria c ON c.id = l.categoria_id
            WHERE l.valor IS NOT NULL
            """, nativeQuery = true)
    List<LimiteEmVigor> emVigor(@Param("usuarioId") UUID usuarioId, @Param("mes") LocalDate mes);

    /**
     * Define o limite a partir do mês. Se já havia uma decisão para o mesmo mês, troca o valor dela. Uma
     * operação só no banco, então dois toques ao mesmo tempo não dão erro. {@code clearAutomatically}: o que o
     * Hibernate tinha na memória ficou velho.
     */
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query(value = """
            INSERT INTO orcamento_limite (usuario_id, categoria_id, mes_inicio, valor)
            VALUES (:usuarioId, :categoriaId, :mes, :valor)
            ON CONFLICT (usuario_id, categoria_id, mes_inicio)
                DO UPDATE SET valor = EXCLUDED.valor, atualizado_em = now()
            """, nativeQuery = true)
    void definir(@Param("usuarioId") UUID usuarioId, @Param("categoriaId") UUID categoriaId,
                 @Param("mes") LocalDate mes, @Param("valor") BigDecimal valor);

    /** Tira o limite a partir do mês: grava a decisão "sem limite" (valor nulo), sem apagar o que valia antes. */
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query(value = """
            INSERT INTO orcamento_limite (usuario_id, categoria_id, mes_inicio, valor)
            VALUES (:usuarioId, :categoriaId, :mes, NULL)
            ON CONFLICT (usuario_id, categoria_id, mes_inicio) DO UPDATE SET valor = NULL, atualizado_em = now()
            """, nativeQuery = true)
    void tirar(@Param("usuarioId") UUID usuarioId, @Param("categoriaId") UUID categoriaId,
               @Param("mes") LocalDate mes);
}
