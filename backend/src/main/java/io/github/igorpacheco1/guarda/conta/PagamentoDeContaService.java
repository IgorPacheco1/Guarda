package io.github.igorpacheco1.guarda.conta;

import io.github.igorpacheco1.guarda.conta.dto.PagarContaRequest;
import io.github.igorpacheco1.guarda.shared.CampoInvalidoException;
import io.github.igorpacheco1.guarda.transacao.TransacaoService;
import io.github.igorpacheco1.guarda.transacao.dto.CriarTransacaoRequest;
import io.github.igorpacheco1.guarda.transacao.dto.TransacaoResponse;
import io.github.igorpacheco1.guarda.usuario.UsuarioAtual;
import lombok.RequiredArgsConstructor;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.UUID;

/**
 * Pagar (ou receber) um vencimento e desfazer (#303, ADR-0039).
 *
 * <ul>
 *   <li>Pagar cria o lançamento (com a categoria e a descrição da conta, e o valor e a data que a
 *       pessoa confirmou) e o pagamento, numa transação só: ou os dois ficam, ou nenhum.</li>
 *   <li>O lançamento é criado pelo {@link TransacaoService}, com as mesmas regras de um lançamento
 *       digitado (data entre 1 ano atrás e 1 ano à frente, categoria visível). Assim ele aparece no
 *       Mês, na Busca, no PDF e na exportação sem nenhum caso especial.</li>
 *   <li>Desfazer apaga o pagamento e o lançamento, também juntos. Excluir o lançamento pela tela
 *       dele também libera o vencimento (o banco apaga o pagamento em cascata).</li>
 * </ul>
 *
 * <p>Fica separado do {@link ContaService} porque é o único ponto em que as contas mexem nos
 * lançamentos: o cadastro não depende do {@link TransacaoService}.
 */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class PagamentoDeContaService {

    private final ContaRepository contas;
    private final ContaPagamentoRepository pagamentos;
    private final TransacaoService transacoes;
    private final UsuarioAtual usuarioAtual;

    /** Paga ou recebe um vencimento e devolve o lançamento criado. */
    @Transactional
    public TransacaoResponse pagar(UUID contaId, PagarContaRequest request) {
        UUID usuarioId = usuarioAtual.id();
        Conta conta = buscarConta(contaId, usuarioId);
        if (!CalendarioDeVencimentos.ehVencimento(conta.getPrimeiroVencimento(), conta.getRepeticao(),
                conta.totalDeVencimentos(), request.vencimento())) {
            throw new CampoInvalidoException("vencimento", "Esta data não é um vencimento da conta.");
        }
        if (pagamentos.findByUsuarioIdAndContaIdAndVencimento(usuarioId, contaId, request.vencimento()).isPresent()) {
            throw new VencimentoJaPagoException();
        }

        TransacaoResponse lancamento = transacoes.criar(new CriarTransacaoRequest(null, request.valor(),
                request.data(), conta.getDescricao(), conta.getCategoria().getId())).transacao();
        try {
            // saveAndFlush: se outro pedido pagou o mesmo vencimento ao mesmo tempo, a chave única
            // do banco recusa aqui, e a exceção desfaz também o lançamento recém-criado.
            pagamentos.saveAndFlush(new ContaPagamento(usuarioId, contaId, request.vencimento(), lancamento.id()));
        } catch (DataIntegrityViolationException e) {
            throw new VencimentoJaPagoException();
        }
        return lancamento;
    }

    /** Desfaz o pagamento de um vencimento: apaga o pagamento e o lançamento que ele gerou. */
    @Transactional
    public void desfazer(UUID contaId, LocalDate vencimento) {
        UUID usuarioId = usuarioAtual.id();
        buscarConta(contaId, usuarioId);
        ContaPagamento pagamento = pagamentos.findByUsuarioIdAndContaIdAndVencimento(usuarioId, contaId, vencimento)
                .orElseThrow(PagamentoNaoEncontradoException::new);
        pagamentos.delete(pagamento);
        // Pelo TransacaoService, como a exclusão pela tela do lançamento: o id fica registrado como
        // excluído (#98), e um reenvio atrasado do app não traz o lançamento de volta.
        transacoes.excluir(pagamento.getTransacaoId());
    }

    private Conta buscarConta(UUID contaId, UUID usuarioId) {
        return contas.findByIdAndUsuarioId(contaId, usuarioId).orElseThrow(ContaNaoEncontradaException::new);
    }
}
