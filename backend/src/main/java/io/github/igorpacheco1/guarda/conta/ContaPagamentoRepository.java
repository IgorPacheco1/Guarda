package io.github.igorpacheco1.guarda.conta;

import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** Acesso ao banco para os pagamentos das contas. Toda consulta filtra pela dona, além do RLS. */
public interface ContaPagamentoRepository extends JpaRepository<ContaPagamento, UUID> {

    /** Os pagamentos das contas listadas, para marcar os vencimentos já pagos. */
    List<ContaPagamento> findByUsuarioIdAndContaIdIn(UUID usuarioId, Collection<UUID> contaIds);

    /** O pagamento de um vencimento, para desfazer. */
    Optional<ContaPagamento> findByUsuarioIdAndContaIdAndVencimento(UUID usuarioId, UUID contaId, LocalDate vencimento);
}
