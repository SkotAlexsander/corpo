# Corpo — comida, água e treino

App para anotar o que você come e bebe, montar o treino do mês e ver quanto
falta para bater cada meta. HTML, CSS e JavaScript puros: sem framework, sem
build, sem servidor. Abre offline e instala na tela de início do celular.

**▶ [Abrir o app](https://skotalexsander.github.io/corpo/)** — abre no
navegador e, pelo menu, instala na tela de início.

<p align="center">
  <img src="capturas/hoje-390.png" width="235" alt="Tela Hoje">
  <img src="capturas/treino.png" width="235" alt="Ficha de treino">
  <img src="capturas/treino-calendario.png" width="235" alt="Calendário do mês">
  <img src="capturas/registrar.png" width="235" alt="Tela Registrar">
  <img src="capturas/metas.png" width="235" alt="Metas">
  <img src="capturas/celebracao.png" width="235" alt="Celebração">
</p>

---

## O que ele faz

| | |
|---|---|
| **Água em garrafas** | Você diz quantos ml cabem na sua garrafa; o app calcula quantas fecham o dia e desenha o progresso. `+ garrafa`, `+ copo` ou valor livre, com desfazer. |
| **Alimentos** | 165 alimentos brasileiros embutidos com calorias e macros, busca sem acento, medidas caseiras ("2 unidades", "1 concha"). Dá para cadastrar e apagar os seus. |
| **Metas do dia ou da semana** | Calorias, proteína, carboidrato, gordura, água — mais as que você criar (porções de fruta, cafés, o que for). Meta em `0` desliga e some do painel. |
| **Quanto falta** | Anel de calorias, barras de macro e a conta em ml e em garrafas. Na visão de semana, os 7 dias lado a lado. |
| **Treino do mês** | Escolha uma divisão pronta — corpo inteiro, superior/inferior, ABC, ABCD, Push/Pull/Legs, ABCDE, em casa, cardio+força — ou monte do zero. Diga em que dias treina e o app decide sozinho o treino de cada dia, hoje e no ano que vem. 87 exercícios com nome de academia brasileira. |
| **Ficha e carga** | Cada exercício com séries × repetições e um campo de peso. Ele mostra **a carga da última vez** — é contra ela que se decide se hoje sobe. Riscar exercício a exercício durante o treino, ou concluir tudo num botão. |
| **Calendário e adesão** | O mês inteiro numa grade: feito, previsto, perdido, descanso. Placar da semana, do mês e de treinos seguidos. |
| **Notificações inteligentes** | Chamam pelo seu nome e sabem o contexto: *"Bruno, a água está atrasada hoje — faltam 1,4 L"*, *"Bruno, são 3 treinos seguidos. Não quebra hoje 🔥 — Costas e bíceps"*. Variam a frase, e **calam quando não há o que dizer**: meta batida, dia de descanso ou treino já feito não geram aviso. |
| **Lembrete de beber** | Notificação do sistema mais som, com intervalo e janela de horário. Conta a partir do último gole, não do relógio — quem acabou de beber ganha o intervalo inteiro de silêncio. |
| **Conquistas** | 26 medalhas — de comida e de treino — e sequência de dias. Bater a meta dá parabéns; fechar todas abre a celebração com confete. |
| **Dois temas** | Escuro e claro, ambos completos. O fundo animado é o seu nível de água do dia — sobe conforme você bebe. |
| **Seus dados** | Ficam só no aparelho. Exportar e importar JSON a qualquer momento. |

---

## Rodar

**No computador** — abra `index.html` no navegador. Funciona, mas sem service
worker (o navegador não registra worker em `file://`), então sem cache offline
e sem notificação.

**Servindo (recomendado)** — libera tudo:

```bash
node ferramentas/servir.js          # http://localhost:8080
```

**No celular** — veja `COMO INSTALAR NO CELULAR.txt`. Resumo: o app abre por
Wi-Fi na hora, mas **instalar na tela de início, funcionar offline e notificar
exigem contexto seguro** (HTTPS ou `localhost`); em endereço `http://192.168…`
o navegador bloqueia esses três por padrão. O arquivo explica os dois caminhos.

---

## Onde mexer

| Quero mudar | Arquivo |
|---|---|
| Adicionar ou corrigir um alimento | `alimentos.js` |
| Adicionar exercício ou modelo de divisão | `treinos.js` |
| Qualquer **conta** (metas, garrafas, sequência, datas, lembrete) | `nucleo.js` |
| Telas, eventos, o que aparece onde | `app.js` |
| Cores, tamanhos, responsividade | `style.css` — tudo sai dos tokens no topo |
| A animação do fundo e o confete | `fundo.js` |
| Ícone do app | `ferramentas/gerar_icones.js`, depois `node ferramentas/gerar_icones.js` |
| Lista de conquistas | `CONQUISTAS` em `nucleo.js` |

> ### ⚠️ Mexeu em arquivo da casca? Suba o `VERSAO` do `sw.js`.
>
> O app é cache-primeiro: quem já instalou abre a cópia guardada e só vai à
> rede quando falta arquivo. Publicar sem trocar o `VERSAO` publica **para
> ninguém** — todo aparelho instalado fica na versão velha para sempre, porque
> o navegador só busca um worker novo quando os bytes dele mudam.

---

## Arquitetura

```
index.html      a casca: nenhum conteúdo é montado aqui, só os contêineres
alimentos.js    tabela nutricional (165 itens, por 100 g/ml)
treinos.js      87 exercícios + 9 modelos de divisão + objetivos
nucleo.js       TODA conta. Sem DOM — é o que permite testar no Node puro
fundo.js        canvas do fundo vivo + confete
app.js          estado, telas, eventos. Não calcula nada
style.css       dois temas completos por tokens CSS
sw.js           cache offline + notificação (o Android exige o worker)
```

A regra que sustenta o resto: **`nucleo.js` recebe dado e devolve dado.** Se uma
função precisou de `document`, ela está no arquivo errado. É essa separação que
deixa a bancada rodar 275 verificações de conta sem abrir navegador — e reprovar
de verdade quando a conta erra.

---

## Testes

```bash
node testes/testar.js        # 275 verificações do núcleo, ~2 s
node testes/navegador.js     # 106 verificações em Chromium real, ~60 s
node testes/navegador.js --ver   # com a janela aberta, para assistir
```

A bancada de navegador precisa do Playwright (já instalado na raiz do repo).
Ela mede, entre outras coisas, **vazamento horizontal em 6 larguras** (320 a
1440 px) e o tamanho dos alvos de toque — responsividade verificada por
medição, não por olho.

**A bancada foi testada contra si mesma.** Dezesseis defeitos plantados no
núcleo — data em UTC, garrafa arredondada para baixo, meta semanal sem
converter, semana começando no domingo, `nutrientes` sem dividir por 100,
lembrete ignorando a janela de horário, rotação do treino sem o módulo,
`calendarioDoMes` com mês fixo de 30 dias, adesão contando treino não
concluído, `ultimaCarga` devolvendo a mais antiga — todos reprovados. Bancada
que nunca reprova não vale nada.

Dois passaram cegos na primeira rodada e viraram teste novo: a rotação só era
verificada até a 1ª volta (onde um índice sem módulo acerta por acaso), e
`proximoDiaDeTreino` nunca era chamado antes da data de início do plano.

---

## Limites conhecidos

Ditos na cara, porque descobrir depois é pior:

- **O lembrete com o app fechado é melhor esforço.** A página agenda o aviso e
  reconfere a cada 30 minutos e sempre que você volta ao app. Se o celular
  passar dias sem abrir o Corpo, o sistema pode suspender o agendamento. Só um
  app nativo (APK) garante 100%.
- **Os valores nutricionais são aproximados.** Vieram de referências públicas
  de composição (TACO/IBGE, USDA e rótulos médios). Marca, corte e ponto de
  cozimento mudam o número. Serve para acompanhar tendência, não para
  prescrição clínica.
- **A calculadora de necessidade é estimativa.** Mifflin-St Jeor com fator de
  atividade. O app avisa quando a sugestão cai abaixo do que costuma se
  sustentar, mas ele não substitui nutricionista.
- **Os dados vivem no navegador do aparelho.** Limpar os dados do site apaga o
  histórico. Exporte de vez em quando — o botão está em Metas.
- **Não dá para editar um item já registrado**, só apagar e lançar de novo.
- **O treino não tem cronômetro de descanso** nem histórico de carga em gráfico
  — a carga anterior aparece na ficha, mas a evolução no tempo ainda não.
- **A folha deslizante não prende o `Tab`.** Fecha no Esc e no toque fora, mas
  a navegação por teclado consegue sair dela por trás.

---

## Privacidade

Nada sai do aparelho. Sem conta, sem servidor, sem analytics, sem rede — o app
não faz uma única requisição externa. O que você escreve fica no
`localStorage` do seu navegador e só.

---

## A chave de assinatura (leia se for gerar APK)

Ela **não está neste repositório** e não deve entrar. Mora em
`Documentos\chaves-prato\prato.jks` — ou onde a variável `PRATO_CHAVE`
apontar — e a senha vem de `PRATO_SENHA`:

```bat
set PRATO_SENHA=a-senha-da-chave
python android\montar_apk.py
```

**Por que fora:** quem tem a chave e a senha consegue assinar um APK que o
Android instala **por cima** do Corpo de quem já usa, como se fosse uma
atualização legítima.

**Faça backup dela.** Perder a chave significa nunca mais conseguir atualizar
o app instalado: o Android recusa uma versão assinada por outra chave, e a
única saída passa a ser desinstalar — perdendo o histórico do aparelho.

---

## O nome mudou: era "Prato"

O app faz comida, água **e** treino, e "prato" só dizia a primeira parte. Passou a ser
**Corpo**, que é o que os três módulos têm em comum — entra, sai, e se mantém.

O que **não** mudou, de propósito:

| | Por quê |
|---|---|
| A chave do disco (`prato:estado`) | Trocar apagaria os dados de quem já usa: o registro antigo ficaria órfão sob a chave velha. Todos os apps deste domínio dividem a mesma origem, então o dado sobreviveu à mudança de endereço. |
| A palavra "prato" na tabela de alimentos | Lá ela é **comida**: "Queijo prato", "Prato feito", e a medida caseira *um prato de macarrão*. |
| O `id` da conquista `corpo-e-prato` | Já está gravado no disco de quem a ganhou. Só o nome visível mudou, para "Corpo inteiro". |
| O pacote Java `io.github.skotalexsander.prato` | Renomear pacote Java atravessa 7 arquivos, o manifesto e dois `build.gradle`, e a única forma de verificar é compilando o APK. Não vale o risco por um identificador que ninguém vê. **O rótulo na tela inicial do celular já diz "Corpo".** |

⚠️ **O APK precisa ser remontado** para carregar o nome novo — o que está na Área de
Trabalho ainda é o anterior. E o endereço antigo (`/prato/`) deixou de existir: quem tinha
o app instalado na tela de início precisa instalar de novo a partir do endereço acima. Os
dados continuam lá.
