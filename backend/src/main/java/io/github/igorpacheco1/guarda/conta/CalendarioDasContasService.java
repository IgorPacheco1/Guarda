package io.github.igorpacheco1.guarda.conta;

import io.github.igorpacheco1.guarda.cartao.FaturaService;
import io.github.igorpacheco1.guarda.cartao.LembreteDaFatura;
import io.github.igorpacheco1.guarda.shared.Brasilia;
import io.github.igorpacheco1.guarda.shared.CampoInvalidoException;
import io.github.igorpacheco1.guarda.usuario.UsuarioAtual;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.text.DecimalFormat;
import java.text.DecimalFormatSymbols;
import java.time.Clock;
import java.time.LocalDate;
import java.time.Month;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * Gera o calendário das contas em aberto, em {@code .ics}, para o calendário do aparelho (#304,
 * ADR-0040).
 *
 * <ul>
 *   <li>Um evento de dia inteiro por conta, a partir do primeiro vencimento em aberto de hoje em
 *       diante. O que já passou fica de fora: o calendário não tem como lembrar do passado.</li>
 *   <li>As que se repetem têm {@code RRULE}; as que têm um fim (a parcelada e a de todo mês por
 *       alguns meses), {@code COUNT} com os vencimentos que faltam.
 *       Vencimentos já pagos adiantado saem com {@code EXDATE}.</li>
 *   <li>Conta sem vencimento em aberto daqui para frente (paga, ou com a última parcela no passado)
 *       não entra.</li>
 *   <li>Cada cartão de crédito em uso é um evento que se repete no dia do vencimento da fatura (#409), entre
 *       as contas a pagar. Sem o valor: ele muda todo mês, e o calendário não se atualiza sozinho.</li>
 * </ul>
 */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class CalendarioDasContasService {

    public static final String NOME_PADRAO = "Guardá — Contas";
    public static final int TAMANHO_MAXIMO_DO_NOME = 60;

    private static final Locale PORTUGUES = Locale.forLanguageTag("pt-BR");

    /**
     * Quanto além do último vencimento pago adiantado a busca do próximo em aberto vai, numa conta que
     * se repete para sempre. Dois anos sempre têm um vencimento (até a anual).
     */
    private static final int ANOS_DE_BUSCA = 2;

    private final ContaRepository contas;
    private final ContaPagamentoRepository pagamentos;
    private final FaturaService faturas;
    private final UsuarioAtual usuarioAtual;
    private final Clock clock;

    public String gerar(OpcoesDoCalendario opcoes) {
        String nome = validarNome(opcoes.nome());
        Set<TipoDeConta> tipos = (opcoes.tipos() == null || opcoes.tipos().isEmpty())
                ? Set.of(TipoDeConta.values()) : opcoes.tipos();
        UUID usuarioId = usuarioAtual.id();
        LocalDate hoje = Brasilia.hoje(clock);

        List<Conta> escolhidas = contas.findDaPessoa(usuarioId).stream()
                .filter(conta -> tipos.contains(TipoDeConta.de(conta.getCategoria().getTipo())))
                .toList();
        Map<UUID, Set<LocalDate>> pagos = escolhidas.isEmpty() ? Map.of() : pagamentos
                .findByUsuarioIdAndContaIdIn(usuarioId, escolhidas.stream().map(Conta::getId).toList()).stream()
                .collect(Collectors.groupingBy(ContaPagamento::getContaId,
                        Collectors.mapping(ContaPagamento::getVencimento, Collectors.toSet())));

        List<ArquivoIcs.Evento> eventos = new ArrayList<>();
        for (Conta conta : escolhidas) {
            ArquivoIcs.Evento evento = evento(conta, pagos.getOrDefault(conta.getId(), Set.of()), hoje, opcoes);
            if (evento != null) {
                eventos.add(evento);
            }
        }
        if (tipos.contains(TipoDeConta.PAGAR)) {
            faturas.lembretes().forEach(lembrete -> eventos.add(evento(lembrete, opcoes.detalhes())));
        }
        eventos.sort(Comparator.comparing(ArquivoIcs.Evento::inicio).thenComparing(ArquivoIcs.Evento::titulo));
        return ArquivoIcs.gerar(nome, clock.instant(), eventos);
    }

    private static ArquivoIcs.Evento evento(LembreteDaFatura lembrete, boolean detalhes) {
        return new ArquivoIcs.Evento(
                "cartao-" + lembrete.cartaoId() + "@guarda",
                lembrete.proximoVencimento(),
                "Pagar fatura " + lembrete.apelido(),
                detalhes ? "Cartão de crédito. O valor de cada mês está na tela da fatura, no Guardá." : null,
                mensal(lembrete.diaVencimento()),
                lembrete.pagosDepois());
    }

    /** O evento da conta, ou {@code null} se ela não tem vencimento em aberto de hoje em diante. */
    private static ArquivoIcs.Evento evento(Conta conta, Set<LocalDate> pagos, LocalDate hoje, OpcoesDoCalendario opcoes) {
        Integer total = conta.totalDeVencimentos();
        LocalDate ate;
        if (conta.getRepeticao() == Repeticao.NAO_REPETE) {
            ate = conta.getPrimeiroVencimento();
        } else if (total != null) {
            ate = CalendarioDeVencimentos.ultimo(conta.getPrimeiroVencimento(), total);
        } else {
            ate = pagos.stream().max(Comparator.naturalOrder())
                    .filter(ultimoPago -> ultimoPago.isAfter(hoje)).orElse(hoje).plusYears(ANOS_DE_BUSCA);
        }
        List<CalendarioDeVencimentos.Vencimento> futuros = CalendarioDeVencimentos.entre(conta.getPrimeiroVencimento(),
                conta.getRepeticao(), total, hoje, ate);
        CalendarioDeVencimentos.Vencimento primeiroEmAberto = futuros.stream()
                .filter(v -> !pagos.contains(v.data()))
                .findFirst()
                .orElse(null);
        if (primeiroEmAberto == null) {
            return null;
        }
        LocalDate inicio = primeiroEmAberto.data();
        List<LocalDate> excecoes = pagos.stream().filter(pago -> pago.isAfter(inicio)).sorted().toList();
        Integer restantes = total == null ? null : total - primeiroEmAberto.numero() + 1;
        return new ArquivoIcs.Evento(
                "conta-" + conta.getId() + "@guarda",
                inicio,
                titulo(conta, opcoes.valorNoTitulo()),
                opcoes.detalhes() ? descricao(conta, primeiroEmAberto) : null,
                regra(conta.getRepeticao(), conta.getPrimeiroVencimento(), restantes),
                conta.getRepeticao() == Repeticao.NAO_REPETE ? List.of() : excecoes);
    }

    /**
     * A {@code RRULE} da repetição, ou {@code null} se não repete. Segue a mesma regra do
     * {@link CalendarioDeVencimentos}: o dia vem do <b>primeiro</b> vencimento, e quando ele não existe
     * no mês, cai no último dia. Para o calendário fazer o mesmo:
     * <ul>
     *   <li>dia 31: {@code BYMONTHDAY=-1} (o último dia de cada mês);</li>
     *   <li>dias 29 e 30: o maior dia entre 28 e ele que existe no mês ({@code BYSETPOS=-1});</li>
     *   <li>29/02 todo ano: o último dia de fevereiro.</li>
     * </ul>
     * Sem isso, o calendário pularia os meses que não têm o dia (RFC 5545).
     *
     * @param restantes quantos vencimentos faltam ({@code COUNT}), ou {@code null} na conta sem fim
     */
    static String regra(Repeticao repeticao, LocalDate primeiro, Integer restantes) {
        return switch (repeticao) {
            case NAO_REPETE -> null;
            case ANUAL -> primeiro.getMonth() == Month.FEBRUARY && primeiro.getDayOfMonth() == 29
                    ? "FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=-1" : "FREQ=YEARLY";
            case MENSAL, PARCELADA -> mensal(primeiro.getDayOfMonth())
                    + (restantes == null ? "" : ";COUNT=" + restantes);
        };
    }

    private static String mensal(int dia) {
        return switch (dia) {
            case 29 -> "FREQ=MONTHLY;BYMONTHDAY=28,29;BYSETPOS=-1";
            case 30 -> "FREQ=MONTHLY;BYMONTHDAY=28,29,30;BYSETPOS=-1";
            case 31 -> "FREQ=MONTHLY;BYMONTHDAY=-1";
            default -> "FREQ=MONTHLY";
        };
    }

    /** "Pagar Internet · R$ 99,90" ou "Receber Salário", sem o valor quando a pessoa escolhe. */
    static String titulo(Conta conta, boolean comValor) {
        String acao = TipoDeConta.de(conta.getCategoria().getTipo()) == TipoDeConta.RECEBER ? "Receber " : "Pagar ";
        return acao + conta.getDescricao() + (comValor ? " · " + dinheiro(conta.getValor()) : "");
    }

    /** A categoria e, na conta que tem fim, o que falta ("Parcelas 3 a 10 de 10", "Meses 3 a 12 de 12"). */
    private static String descricao(Conta conta, CalendarioDeVencimentos.Vencimento primeiroEmAberto) {
        String descricao = "Categoria: " + conta.getCategoria().getNome();
        Integer total = conta.totalDeVencimentos();
        if (total == null) {
            return descricao;
        }
        boolean parcelada = conta.getRepeticao() == Repeticao.PARCELADA;
        return descricao + (primeiroEmAberto.numero().equals(total)
                ? "\n%s (%d de %d)".formatted(parcelada ? "Última parcela" : "Último mês", total, total)
                : "\n%s %d a %d de %d".formatted(parcelada ? "Parcelas" : "Meses", primeiroEmAberto.numero(), total, total));
    }

    /** {@code R$ 1.234,50}. */
    static String dinheiro(BigDecimal valor) {
        return "R$ " + new DecimalFormat("#,##0.00", DecimalFormatSymbols.getInstance(PORTUGUES)).format(valor);
    }

    /**
     * O nome do calendário vem da URL: caracteres de controle saem (uma quebra de linha não pode
     * abrir uma linha nova no arquivo), e o tamanho é limitado. Vazio usa o padrão.
     */
    static String validarNome(String nome) {
        if (nome == null) {
            return NOME_PADRAO;
        }
        String limpo = nome.codePoints()
                .filter(c -> !Character.isISOControl(c))
                .collect(StringBuilder::new, StringBuilder::appendCodePoint, StringBuilder::append)
                .toString().strip();
        if (limpo.isEmpty()) {
            return NOME_PADRAO;
        }
        if (limpo.codePointCount(0, limpo.length()) > TAMANHO_MAXIMO_DO_NOME) {
            throw new CampoInvalidoException("nome",
                    "O nome do calendário pode ter no máximo %d caracteres.".formatted(TAMANHO_MAXIMO_DO_NOME));
        }
        return limpo;
    }
}
