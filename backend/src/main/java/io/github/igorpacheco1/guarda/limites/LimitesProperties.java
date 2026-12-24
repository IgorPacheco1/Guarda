package io.github.igorpacheco1.guarda.limites;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

import java.time.Duration;

/**
 * Limites de requisições e de criação de contas (ADR-0035), ajustáveis em {@code guarda.limites.*}
 * sem mexer no código.
 *
 * @param maxRequisicoes       requisições à API aceitas por IP dentro da janela
 * @param janelaDasRequisicoes duração da janela do limite geral
 * @param maxCadastros         contas novas aceitas por IP dentro da janela
 * @param janelaDosCadastros   duração da janela do limite de cadastro
 * @param maxPrevias           prévias de importação aceitas por pessoa dentro da janela (#275)
 * @param janelaDasPrevias     duração da janela do limite de prévias
 * @param maxCopias            cópias para usar sem internet aceitas por pessoa dentro da janela (#333)
 * @param janelaDasCopias      duração da janela do limite de cópias
 * @param maxEmails            e-mails aceitos para o mesmo endereço dentro da janela (#363)
 * @param janelaDosEmails      duração da janela do limite de e-mails
 * @param maxPedidosDeSenha    pedidos de "esqueci a senha" aceitos por IP dentro da janela (#365)
 * @param janelaDosPedidosDeSenha duração da janela do limite de pedidos de senha
 */
@ConfigurationProperties("guarda.limites")
public record LimitesProperties(
        @DefaultValue("120") int maxRequisicoes,
        @DefaultValue("1m") Duration janelaDasRequisicoes,
        @DefaultValue("3") int maxCadastros,
        @DefaultValue("1h") Duration janelaDosCadastros,
        @DefaultValue("10") int maxPrevias,
        @DefaultValue("1h") Duration janelaDasPrevias,
        @DefaultValue("30") int maxCopias,
        @DefaultValue("1h") Duration janelaDasCopias,
        @DefaultValue("5") int maxEmails,
        @DefaultValue("1h") Duration janelaDosEmails,
        @DefaultValue("10") int maxPedidosDeSenha,
        @DefaultValue("1h") Duration janelaDosPedidosDeSenha
) {
}
