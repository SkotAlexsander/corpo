# Prato — o que dá para fazer a seguir

Revisado em 08/08/2026, depois da versão 1.2 (plano de goles, botões na
notificação e sete melhorias de organização).

Ordenado por **atrito removido por hora de trabalho**. A pergunta que ordena
a lista continua sendo uma só: *o que faz a pessoa continuar registrando no
15º dia?*

---

## Já feito (não é mais opção)

Fica aqui para não voltar à mesa: refeições salvas, porção lembrada, botões
na notificação, copiar o dia anterior, editar item registrado, peso com
tendência, cronômetro de descanso, gráfico de carga por exercício, plano de
goles, APK com alarme nativo.

---

## O diagnóstico de agora

O app ficou **muito bom em capturar** e ainda é **fraco em devolver**. Você
registra comida, água, treino, carga e peso — e o que ele mostra de volta é
quase todo do dia de hoje. A semana tem 7 quadradinhos; o mês tem um
calendário. Não existe o momento em que o app diz *"foi assim que seu mês
foi"*.

Para alguém que quer se organizar, essa devolução é o pagamento. Sem ela, o
app é um caderno — e caderno a gente abandona.

O segundo gargalo é físico: **para registrar água você precisa abrir o app**.
Os botões na notificação resolvem no horário do copo; fora dele, não.

---

## GRUPO A — Devolver o que foi capturado

| | O quê | Por quê | Custo |
|---|---|---|---|
| A1 | **Relatório da semana e do mês** | Uma tela com médias, dias batidos, evolução de peso e carga, melhor e pior dia. É o pagamento pelo registro | médio |
| A2 | **Comparar semanas** | "Esta semana × a anterior" em cinco números. Mostra direção, que é o que importa | baixo |
| A3 | **Exportar um resumo em PDF/imagem** | Para levar ao nutricionista ou ao personal sem mandar um JSON | médio |
| A4 | **Correlações honestas** | "Nos dias em que você treinou, bebeu 30% mais água." Só o que o dado sustenta, sem inventar causa | médio |

## GRUPO B — Registrar sem abrir o app

| | O quê | Por quê | Custo |
|---|---|---|---|
| B1 | **Widget na tela de início** | "+250 ml" a um toque, de qualquer lugar. Para água é o maior ganho possível | médio |
| B2 | **Bloco nos Ajustes Rápidos** | O mesmo, na cortina de notificação | baixo |
| B3 | **Notificação fixa com o progresso** | Barra permanente com "1,2 / 2 L" e um botão. Discreta, sempre à mão | baixo |
| B4 | **Atalhos ao segurar o ícone** | "Registrar água", "Treino de hoje" | baixo |

## GRUPO C — O app pensar junto

| | O quê | Por quê | Custo |
|---|---|---|---|
| C1 | **Água extra em dia de treino** | Ele já sabe que hoje é dia de perna. Podia pedir 500 ml a mais, automaticamente | baixo |
| C2 | **Metas por dia da semana** | Fim de semana não é segunda-feira. Meta única para os 7 dias é ficção | médio |
| C3 | **Semana de deload no treino** | A cada 4–6 semanas, reduzir volume. O plano já sabe as datas | médio |
| C4 | **Sugestão de progressão de carga** | "Fechou 3× as 12 repetições: sobe 2,5 kg?" Pergunta, não manda | baixo |
| C5 | **Jejum intermitente** | Janela de alimentação com contador. Muita gente organiza o dia por ela | médio |

## GRUPO D — Menos digitação ainda

| | O quê | Por quê | Custo |
|---|---|---|---|
| D1 | **Código de barras** | O recurso que mais impressiona. ⚠️ Exige rede — ver a ressalva abaixo | alto |
| D2 | **Receitas** | Montar "meu shake" com 5 ingredientes e virar UM item reutilizável | médio |
| D3 | **Apelidos na busca** | "franguinho", "pão na chapa" — como você fala, não como a tabela nomeia | baixo |
| D4 | **Recentes por frequência** | Hoje é por recência pura; o que você mais registra devia vir antes | baixo |
| D5 | **Tabela TACO completa (~600 itens)** | Cobre a cauda longa. Custa ~350 kB, então carregar sob demanda | médio |

## GRUPO E — Corpo além do peso

| | O quê | Por quê | Custo |
|---|---|---|---|
| E1 | **Medidas (cintura, braço, peito)** | Em recomposição a balança mente e a fita não | baixo |
| E2 | **Fotos de progresso** | Ficam no aparelho, comparação lado a lado. É o que convence quando o número trava | médio |
| E3 | **Suplementos e remédios** | Creatina, vitamina D, o que for — com lembrete próprio | baixo |
| E4 | **Sono** | Fecha o triângulo com comida e treino | médio |

## GRUPO F — Encanamento

| | O quê | Por quê | Custo |
|---|---|---|---|
| F1 | **Backup automático** | Exportar sozinho para a pasta Downloads a cada X dias. Hoje depende de você lembrar | baixo |
| F2 | **Editar a ficha do treino** | Trocar a divisão inteira dá; tirar um exercício que machuca o ombro, não | médio |
| F3 | **Duração do treino** | Começar/parar e entrar no histórico | baixo |
| F4 | **Prender o `Tab` na folha** | Acessibilidade: a navegação por teclado escapa da folha aberta | baixo |
| F5 | **Health Connect** | Puxar passos e peso de balança inteligente. ⚠️ Sai do aparelho | alto |

---

## As ressalvas que valem mais que os recursos

**Código de barras e Health Connect quebram a promessa central.** Hoje o app
não faz **uma única** requisição externa — e isso é verificável: o APK não
tem permissão de INTERNET. Adotar qualquer um dos dois troca essa garantia
por conveniência. Se for para fazer, que seja com opção explícita, desligada
por padrão, e dizendo na tela que aquele recurso sai do aparelho.

**Notificação com o app fechado há dias continua sendo melhor esforço**, mesmo
no APK. O `AlarmManager` dispara, mas fabricante agressivo com bateria (Xiaomi,
Samsung com otimização ligada) pode matar o app. A saída real é pedir isenção
de bateria na primeira abertura — trabalho pequeno, ganho grande, e ainda não
foi feito.

---

## O que eu NÃO faria

- **Calorias gastas no treino.** O app sabe que você treinou, não quanto
  queimou. Toda estimativa por exercício erra muito, e somar número inventado
  às calorias disponíveis é pior que não somar.
- **Dicas automáticas de nutrição ou progressão como ordem.** Sem
  profissional atrás, vira palpite com cara de prescrição. Perguntar ("sobe
  2,5 kg?") é diferente de mandar.
- **Gamificação pesada** (pontos, níveis, ranking). As 26 conquistas já dão o
  reforço. Streak que "quebra" faz gente abandonar em vez de voltar.
- **Rede social / comparar com amigos.** Muda a natureza do produto e traz
  junto o pior da comparação corporal.
