package io.github.igorpacheco1.guarda.meta;

import io.github.igorpacheco1.guarda.ComoUsuarioDeTeste;
import io.github.igorpacheco1.guarda.meta.dto.MetaResponse;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import java.math.BigDecimal;
import java.util.UUID;

import static org.hamcrest.Matchers.containsInAnyOrder;
import static org.hamcrest.Matchers.endsWith;
import static org.hamcrest.Matchers.nullValue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Só a camada HTTP das metas (#443): validação, status e formato dos erros. O service é simulado. */
@ComoUsuarioDeTeste
@WebMvcTest(MetaController.class)
class MetaControllerTests {

    private static final String URL = "/api/v1/metas";
    private static final UUID ID = UUID.fromString("3f2b8c1e-7a4d-4c1b-9e2a-5d6f7a8b9c0d");
    private static final MetaResponse META = new MetaResponse(ID, "Viagem", new BigDecimal("3000.00"), "plane", "azul",
            null, false, new BigDecimal("300.00"), new BigDecimal("2700.00"), new BigDecimal("10.0"), false, null);
    private static final String MOVIMENTO = """
            {"id": "9b1d4e2a-6c3f-4a8b-b7d5-1e2f3a4b5c6d", "tipo": "GUARDAR", "valor": 300.00, "data": "2027-01-10"}
            """;

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private MetaService service;

    @Test
    void criarRetorna201ComLocation() throws Exception {
        when(service.criar(any())).thenReturn(META);

        enviar(URL, "{\"nome\": \"Viagem\", \"valor\": 3000.00}")
                .andExpect(status().isCreated())
                .andExpect(header().string("Location", endsWith(URL + "/" + ID)))
                .andExpect(jsonPath("$.falta").value(2700.00))
                .andExpect(jsonPath("$.prazo").value(nullValue()))
                .andExpect(jsonPath("$.porMes").value(nullValue()));
    }

    @Test
    void dadosInvalidosDao400ComCadaCampo() throws Exception {
        enviar(URL, "{}").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.erros[*].campo", containsInAnyOrder("nome", "valor")));
        enviar(URL, """
                {"nome": "%s", "valor": 0, "icone": "foguete", "cor": "dourado", "prazo": "2027-13"}
                """.formatted("a".repeat(51)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.erros[*].campo",
                        containsInAnyOrder("nome", "valor", "icone", "cor", "prazo")));
        verify(service, never()).criar(any());
    }

    @Test
    void movimentoNovoDa201_EReenvioDa200() throws Exception {
        when(service.movimentar(eq(ID), any())).thenReturn(new ResultadoDoMovimento(META, true))
                .thenReturn(new ResultadoDoMovimento(META, false));

        enviar(URL + "/" + ID + "/movimentos", MOVIMENTO).andExpect(status().isCreated())
                .andExpect(jsonPath("$.guardado").value(300.00));
        enviar(URL + "/" + ID + "/movimentos", MOVIMENTO).andExpect(status().isOk());
    }

    @Test
    void movimentoInvalidoDa400() throws Exception {
        enviar(URL + "/" + ID + "/movimentos", "{\"valor\": -1}").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.erros[*].campo", containsInAnyOrder("id", "tipo", "valor", "data")));
        enviar(URL + "/" + ID + "/movimentos", MOVIMENTO.replace("GUARDAR", "RENDER"))
                .andExpect(status().isBadRequest());
        verify(service, never()).movimentar(any(), any());
    }

    @Test
    void arquivarSemDizerASituacaoDa400() throws Exception {
        mockMvc.perform(put(URL + "/" + ID + "/arquivada").contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.erros[0].campo").value("arquivada"));
        verify(service, never()).arquivar(any(), anyBoolean());
    }

    @Test
    void desfazerComODinheiroJaRetiradoDa409() throws Exception {
        UUID movimento = UUID.randomUUID();
        doThrow(new DinheiroJaRetiradoException()).when(service).desfazer(ID, movimento);

        mockMvc.perform(delete(URL + "/" + ID + "/movimentos/" + movimento))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.title").value("Dinheiro já retirado"));
    }

    private ResultActions enviar(String url, String corpo) throws Exception {
        return mockMvc.perform(post(url).contentType(MediaType.APPLICATION_JSON).content(corpo));
    }
}
