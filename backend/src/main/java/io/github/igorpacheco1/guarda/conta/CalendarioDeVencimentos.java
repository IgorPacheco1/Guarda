package io.github.igorpacheco1.guarda.conta;

import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;

/**
 * Calcula os vencimentos de uma conta a partir da regra (ADR-0039): eles não ficam gravados.
 *
 * <p>Sem Spring e sem banco, para as regras de data serem testadas sozinhas. Cada vencimento é
 * calculado a partir do <b>primeiro</b> (e não do anterior): assim uma conta do dia 31 cai em
 * 30/04 e volta a 31/05, em vez de "grudar" no dia 30 depois do primeiro mês curto. O
 * {@link LocalDate#plusMonths} e o {@link LocalDate#plusYears} já levam o dia para o último dia do
 * mês quando ele não existe (31/04 vira 30/04; 29/02 vira 28/02 num ano que não é bissexto).
 */
public final class CalendarioDeVencimentos {

    private CalendarioDeVencimentos() {
    }

    /** Um vencimento calculado. {@code numero} é a posição dele (1, 2...), só quando a conta tem um total. */
    public record Vencimento(LocalDate data, Integer numero) {
    }

    /**
     * Os vencimentos da regra entre {@code de} e {@code ate}, com as duas pontas incluídas, em ordem.
     * Uma conta que se repete para sempre não vira uma lista sem fim: só entra o período pedido.
     *
     * @param total quantos vencimentos a conta tem ({@link Conta#totalDeVencimentos()}), ou {@code null}
     *              se ela não tem um total. Com total, eles vêm numerados e param no último.
     */
    public static List<Vencimento> entre(LocalDate primeiro, Repeticao repeticao, Integer total,
                                         LocalDate de, LocalDate ate) {
        List<Vencimento> vencimentos = new ArrayList<>();
        if (ate.isBefore(de) || ate.isBefore(primeiro)) {
            return vencimentos;
        }
        switch (repeticao) {
            case NAO_REPETE -> {
                if (!primeiro.isBefore(de)) {
                    vencimentos.add(new Vencimento(primeiro, null));
                }
            }
            case MENSAL, PARCELADA -> porMes(primeiro, total, de, ate, vencimentos);
            case ANUAL -> {
                // Começa perto de "de", sem andar ano a ano desde o primeiro vencimento.
                long n = Math.max(0, ChronoUnit.YEARS.between(primeiro, de) - 1);
                for (LocalDate data = primeiro.plusYears(n); !data.isAfter(ate); data = primeiro.plusYears(++n)) {
                    if (!data.isBefore(de)) {
                        vencimentos.add(new Vencimento(data, null));
                    }
                }
            }
        }
        return vencimentos;
    }

    private static void porMes(LocalDate primeiro, Integer total, LocalDate de, LocalDate ate,
                               List<Vencimento> vencimentos) {
        // Começa um mês antes do mês de "de" (ou no primeiro), em vez de andar mês a mês desde o
        // primeiro vencimento: uma conta de 10 anos atrás não custa 120 voltas.
        long n = Math.max(0, ChronoUnit.MONTHS.between(primeiro.withDayOfMonth(1), de.withDayOfMonth(1)) - 1);
        for (; total == null || n < total; n++) {
            LocalDate data = primeiro.plusMonths(n);
            if (data.isAfter(ate)) {
                break;
            }
            if (!data.isBefore(de)) {
                vencimentos.add(new Vencimento(data, total == null ? null : (int) n + 1));
            }
        }
    }

    /** O último vencimento de uma conta que tem um total (para a tela mostrar "última: 20/07/2027"). */
    public static LocalDate ultimo(LocalDate primeiro, int total) {
        return primeiro.plusMonths(total - 1L);
    }

    /** {@code true} se a data é um vencimento da regra (para conferir um pagamento, #303). */
    public static boolean ehVencimento(LocalDate primeiro, Repeticao repeticao, Integer total, LocalDate data) {
        return entre(primeiro, repeticao, total, data, data).stream().anyMatch(v -> v.data().equals(data));
    }
}
