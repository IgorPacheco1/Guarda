# Imagem da API do Guardá para a produção (ADR-0042, #357).
#
# Duas etapas:
# 1. "build": compila com o JDK e o Maven Wrapper e gera o .jar. Os testes NÃO rodam aqui,
#    porque os de integração precisam do Docker (Testcontainers), que não existe dentro do build.
#    Eles continuam obrigatórios no CI, antes de qualquer merge.
# 2. "execucao": só o JRE e o .jar. Fica menor e sem as ferramentas de compilação.
#
# As imagens base ficam presas ao Java 21 e ao Ubuntu 24.04 ("noble"): sem o "noble", a tag passou a
# apontar para outra versão do Ubuntu sem aviso. O Dependabot (ecossistema docker) acompanha as duas.
#
# Construir (na raiz do repositório):  docker build -t guarda-api ./backend
# Rodar localmente: ver "Imagem Docker" no backend/README.md.

# ---------- 1. build ----------
FROM eclipse-temurin:21-jdk-noble AS build
WORKDIR /app

# Primeiro só o que define as dependências: se o código mudar e o pom não, o Docker reaproveita
# esta camada e não baixa tudo de novo.
COPY mvnw pom.xml lombok.config ./
COPY .mvn .mvn
RUN chmod +x mvnw && ./mvnw -B -q dependency:go-offline

COPY src src
RUN ./mvnw -B -q -DskipTests package && cp target/*.jar app.jar

# ---------- 2. execução ----------
FROM eclipse-temurin:21-jre-noble AS execucao

# Liga a imagem ao repositório no GitHub (o pacote do GHCR aparece na página do repositório).
LABEL org.opencontainers.image.source="https://github.com/IgorPacheco1/Guarda" \
      org.opencontainers.image.title="guarda-api" \
      org.opencontainers.image.description="API do Guardá: controle financeiro pessoal" \
      org.opencontainers.image.licenses="PolyForm-Noncommercial-1.0.0"

WORKDIR /app

# Roda com um usuário sem privilégios, e não como root.
RUN useradd --system --no-create-home guarda
USER guarda

COPY --from=build /app/app.jar app.jar

# Ajustes da JVM para a VPS (servidor sempre ligado, container com limite de 1 GB e 1 vCPU):
# - MaxRAMPercentage=70: o heap usa até 70% da memória do container; o resto fica para a própria
#   JVM (classes, threads, buffers), que no Spring passa de 200 MB.
# - SerialGC: o coletor de lixo mais leve, o certo para uma CPU só.
# - ExitOnOutOfMemoryError: se faltar memória, o processo termina e o Docker o reinicia, em vez de
#   ficar de pé respondendo errado.
# O TieredStopAtLevel=1 do spike #224 saiu: ele acelerava a subida no plano grátis, mas deixava o
# código mais lento depois. Aqui a API sobe uma vez por release.
ENV JAVA_TOOL_OPTIONS="-XX:MaxRAMPercentage=70 -XX:+UseSerialGC -XX:+ExitOnOutOfMemoryError"

# Porta fixa: quem publica é o compose de produção, e só para a rede interna do Docker.
EXPOSE 8080

# Saúde da API pelo /actuator/health, sem instalar curl na imagem: o bash abre a conexão sozinho.
# start-period: tempo para o Spring subir e o Flyway rodar as migrations antes de contar as falhas.
HEALTHCHECK --interval=30s --timeout=5s --start-period=90s --retries=3 \
  CMD ["bash", "-c", "exec 3<>/dev/tcp/127.0.0.1/8080 && printf 'GET /actuator/health HTTP/1.0\\r\\nHost: localhost\\r\\n\\r\\n' >&3 && grep -q '\"UP\"' <&3"]

ENTRYPOINT ["java", "-jar", "app.jar"]
