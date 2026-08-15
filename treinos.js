/* Corpo — biblioteca de treino
 *
 * Exercícios e modelos de divisão (ABC, PPL, superior/inferior…) com os
 * nomes que se usa em academia no Brasil. É dado, não lógica: quem monta
 * o mês e decide o treino do dia é o `nucleo.js`.
 *
 * Campos do exercício:
 *   id  chave estável — é por ela que a carga é lembrada entre os meses.
 *       Nunca renomear um id existente: renomear apaga o histórico de carga.
 *   n   nome  ·  g  grupo muscular  ·  e  equipamento
 *
 * Campos da sessão do modelo:
 *   chave  A, B, C…  ·  nome  ·  grupos  ·  ex  [[id, séries, repetições], …]
 *
 * As repetições são o ponto de partida para HIPERTROFIA. O núcleo reajusta
 * a faixa quando o objetivo é força ou resistência — a mesma sessão serve
 * aos três, mudando série e repetição, não exercício.
 */
(function (raiz, fabrica) {
  var api = fabrica();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else raiz.TREINOS = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // ══════════════════════════════════════════════════════════════════════
  //  Grupos musculares
  // ══════════════════════════════════════════════════════════════════════

  var GRUPOS = {
    peito:       { nome: 'Peito',       emoji: '🫀' },
    costas:      { nome: 'Costas',      emoji: '🦅' },
    pernas:      { nome: 'Pernas',      emoji: '🦵' },
    gluteos:     { nome: 'Glúteos',     emoji: '🍑' },
    panturrilha: { nome: 'Panturrilha', emoji: '🦶' },
    ombros:      { nome: 'Ombros',      emoji: '🎽' },
    biceps:      { nome: 'Bíceps',      emoji: '💪' },
    triceps:     { nome: 'Tríceps',     emoji: '🔱' },
    abdomen:     { nome: 'Abdômen',     emoji: '🧱' },
    cardio:      { nome: 'Cardio',      emoji: '🏃' },
    mobilidade:  { nome: 'Mobilidade',  emoji: '🧘' }
  };

  // ══════════════════════════════════════════════════════════════════════
  //  Exercícios
  // ══════════════════════════════════════════════════════════════════════

  var EXERCICIOS = [
    // ─── Peito ───────────────────────────────────────────────────────
    { id: 'supino-reto',           n: 'Supino reto com barra',        g: 'peito',   e: 'barra' },
    { id: 'supino-reto-halter',    n: 'Supino reto com halteres',     g: 'peito',   e: 'halter' },
    { id: 'supino-inclinado',      n: 'Supino inclinado com barra',   g: 'peito',   e: 'barra' },
    { id: 'supino-inclinado-halt', n: 'Supino inclinado com halteres', g: 'peito',  e: 'halter' },
    { id: 'supino-declinado',      n: 'Supino declinado',             g: 'peito',   e: 'barra' },
    { id: 'supino-fechado',        n: 'Supino fechado',               g: 'triceps', e: 'barra' },
    { id: 'crucifixo',             n: 'Crucifixo com halteres',       g: 'peito',   e: 'halter' },
    { id: 'voador',                n: 'Voador (peck deck)',           g: 'peito',   e: 'máquina' },
    { id: 'crossover',             n: 'Crossover na polia',           g: 'peito',   e: 'cabo' },
    { id: 'flexao',                n: 'Flexão de braço',              g: 'peito',   e: 'peso do corpo' },
    { id: 'mergulho-paralelas',    n: 'Mergulho nas paralelas',       g: 'peito',   e: 'peso do corpo' },
    { id: 'pullover',              n: 'Pullover',                     g: 'peito',   e: 'halter' },

    // ─── Costas ──────────────────────────────────────────────────────
    { id: 'barra-fixa',            n: 'Barra fixa',                   g: 'costas',  e: 'peso do corpo' },
    { id: 'puxada-frente',         n: 'Puxada frente na polia',       g: 'costas',  e: 'cabo' },
    { id: 'puxada-triangulo',      n: 'Puxada com triângulo',         g: 'costas',  e: 'cabo' },
    { id: 'remada-curvada',        n: 'Remada curvada com barra',     g: 'costas',  e: 'barra' },
    { id: 'remada-unilateral',     n: 'Remada unilateral (serrote)',  g: 'costas',  e: 'halter' },
    { id: 'remada-baixa',          n: 'Remada baixa na polia',        g: 'costas',  e: 'cabo' },
    { id: 'remada-cavalinho',      n: 'Remada cavalinho',             g: 'costas',  e: 'barra' },
    { id: 'terra',                 n: 'Levantamento terra',           g: 'costas',  e: 'barra' },
    { id: 'pulldown',              n: 'Pulldown com braço estendido', g: 'costas',  e: 'cabo' },
    { id: 'hiperextensao',         n: 'Hiperextensão lombar',         g: 'costas',  e: 'peso do corpo' },

    // ─── Pernas ──────────────────────────────────────────────────────
    { id: 'agachamento-livre',     n: 'Agachamento livre',            g: 'pernas',  e: 'barra' },
    { id: 'agachamento-smith',     n: 'Agachamento no Smith',         g: 'pernas',  e: 'máquina' },
    { id: 'agachamento-corpo',     n: 'Agachamento (peso do corpo)',  g: 'pernas',  e: 'peso do corpo' },
    { id: 'leg-press',             n: 'Leg press 45°',                g: 'pernas',  e: 'máquina' },
    { id: 'hack',                  n: 'Agachamento hack',             g: 'pernas',  e: 'máquina' },
    { id: 'cadeira-extensora',     n: 'Cadeira extensora',            g: 'pernas',  e: 'máquina' },
    { id: 'mesa-flexora',          n: 'Mesa flexora',                 g: 'pernas',  e: 'máquina' },
    { id: 'cadeira-flexora',       n: 'Cadeira flexora',              g: 'pernas',  e: 'máquina' },
    { id: 'stiff',                 n: 'Stiff',                        g: 'pernas',  e: 'barra' },
    { id: 'terra-romeno',          n: 'Levantamento terra romeno',    g: 'pernas',  e: 'barra' },
    { id: 'afundo',                n: 'Afundo (passada)',             g: 'pernas',  e: 'halter' },
    { id: 'bulgaro',               n: 'Agachamento búlgaro',          g: 'pernas',  e: 'halter' },
    { id: 'agachamento-sumo',      n: 'Agachamento sumô',             g: 'pernas',  e: 'halter' },
    { id: 'adutora',               n: 'Cadeira adutora',              g: 'pernas',  e: 'máquina' },
    { id: 'abdutora',              n: 'Cadeira abdutora',             g: 'gluteos', e: 'máquina' },
    { id: 'elevacao-pelvica',      n: 'Elevação pélvica',             g: 'gluteos', e: 'barra' },
    { id: 'coice-polia',           n: 'Coice na polia',               g: 'gluteos', e: 'cabo' },
    { id: 'ponte-gluteo',          n: 'Ponte de glúteo',              g: 'gluteos', e: 'peso do corpo' },
    { id: 'panturrilha-pe',        n: 'Panturrilha em pé',            g: 'panturrilha', e: 'máquina' },
    { id: 'panturrilha-sentado',   n: 'Panturrilha sentado',          g: 'panturrilha', e: 'máquina' },

    // ─── Ombros ──────────────────────────────────────────────────────
    { id: 'desenvolvimento-barra', n: 'Desenvolvimento com barra',    g: 'ombros',  e: 'barra' },
    { id: 'desenvolvimento-halt',  n: 'Desenvolvimento com halteres', g: 'ombros',  e: 'halter' },
    { id: 'arnold',                n: 'Desenvolvimento Arnold',       g: 'ombros',  e: 'halter' },
    { id: 'elevacao-lateral',      n: 'Elevação lateral',             g: 'ombros',  e: 'halter' },
    { id: 'elevacao-frontal',      n: 'Elevação frontal',             g: 'ombros',  e: 'halter' },
    { id: 'crucifixo-inverso',     n: 'Crucifixo inverso',            g: 'ombros',  e: 'halter' },
    { id: 'remada-alta',           n: 'Remada alta',                  g: 'ombros',  e: 'barra' },
    { id: 'encolhimento',          n: 'Encolhimento de ombros',       g: 'ombros',  e: 'halter' },
    { id: 'face-pull',             n: 'Face pull',                    g: 'ombros',  e: 'cabo' },

    // ─── Bíceps ──────────────────────────────────────────────────────
    { id: 'rosca-direta',          n: 'Rosca direta com barra',       g: 'biceps',  e: 'barra' },
    { id: 'rosca-alternada',       n: 'Rosca alternada',              g: 'biceps',  e: 'halter' },
    { id: 'rosca-martelo',         n: 'Rosca martelo',                g: 'biceps',  e: 'halter' },
    { id: 'rosca-scott',           n: 'Rosca scott',                  g: 'biceps',  e: 'barra' },
    { id: 'rosca-concentrada',     n: 'Rosca concentrada',            g: 'biceps',  e: 'halter' },
    { id: 'rosca-inversa',         n: 'Rosca inversa',                g: 'biceps',  e: 'barra' },
    { id: 'rosca-polia',           n: 'Rosca na polia',               g: 'biceps',  e: 'cabo' },

    // ─── Tríceps ─────────────────────────────────────────────────────
    { id: 'triceps-testa',         n: 'Tríceps testa',                g: 'triceps', e: 'barra' },
    { id: 'triceps-corda',         n: 'Tríceps na corda',             g: 'triceps', e: 'cabo' },
    { id: 'triceps-barra',         n: 'Tríceps na barra (polia)',     g: 'triceps', e: 'cabo' },
    { id: 'triceps-frances',       n: 'Tríceps francês',              g: 'triceps', e: 'halter' },
    { id: 'triceps-banco',         n: 'Mergulho no banco',            g: 'triceps', e: 'peso do corpo' },
    { id: 'triceps-coice',         n: 'Tríceps coice',                g: 'triceps', e: 'halter' },

    // ─── Abdômen ─────────────────────────────────────────────────────
    { id: 'abdominal-supra',       n: 'Abdominal supra',              g: 'abdomen', e: 'peso do corpo' },
    { id: 'abdominal-infra',       n: 'Abdominal infra',              g: 'abdomen', e: 'peso do corpo' },
    { id: 'prancha',               n: 'Prancha isométrica',           g: 'abdomen', e: 'peso do corpo' },
    { id: 'prancha-lateral',       n: 'Prancha lateral',              g: 'abdomen', e: 'peso do corpo' },
    { id: 'elevacao-pernas',       n: 'Elevação de pernas',           g: 'abdomen', e: 'peso do corpo' },
    { id: 'abdominal-obliquo',     n: 'Abdominal oblíquo',            g: 'abdomen', e: 'peso do corpo' },
    { id: 'abdominal-bicicleta',   n: 'Abdominal bicicleta',          g: 'abdomen', e: 'peso do corpo' },
    { id: 'abdominal-remador',     n: 'Abdominal remador',            g: 'abdomen', e: 'peso do corpo' },

    // ─── Cardio ──────────────────────────────────────────────────────
    { id: 'esteira',               n: 'Esteira',                      g: 'cardio',  e: 'máquina' },
    { id: 'bicicleta',             n: 'Bicicleta ergométrica',        g: 'cardio',  e: 'máquina' },
    { id: 'eliptico',              n: 'Elíptico',                     g: 'cardio',  e: 'máquina' },
    { id: 'escada',                n: 'Escada (simulador)',           g: 'cardio',  e: 'máquina' },
    { id: 'remo-ergometro',        n: 'Remo ergômetro',               g: 'cardio',  e: 'máquina' },
    { id: 'corrida',               n: 'Corrida',                      g: 'cardio',  e: 'ar livre' },
    { id: 'caminhada',             n: 'Caminhada',                    g: 'cardio',  e: 'ar livre' },
    { id: 'pular-corda',           n: 'Pular corda',                  g: 'cardio',  e: 'peso do corpo' },
    { id: 'burpee',                n: 'Burpee',                       g: 'cardio',  e: 'peso do corpo' },
    { id: 'polichinelo',           n: 'Polichinelo',                  g: 'cardio',  e: 'peso do corpo' },
    { id: 'montanhista',           n: 'Escalador (mountain climber)', g: 'cardio',  e: 'peso do corpo' },
    { id: 'hiit',                  n: 'HIIT',                         g: 'cardio',  e: 'peso do corpo' },

    // ─── Mobilidade ──────────────────────────────────────────────────
    { id: 'alongamento',           n: 'Alongamento geral',            g: 'mobilidade', e: 'peso do corpo' },
    { id: 'mobilidade-quadril',    n: 'Mobilidade de quadril',        g: 'mobilidade', e: 'peso do corpo' },
    { id: 'mobilidade-ombro',      n: 'Mobilidade de ombro',          g: 'mobilidade', e: 'peso do corpo' }
  ];

  // ══════════════════════════════════════════════════════════════════════
  //  Modelos de divisão
  //
  //  `dias` é a sugestão de dias da semana (0=domingo … 6=sábado) — o
  //  usuário troca à vontade. `freq` é a frequência para a qual o modelo
  //  foi desenhado: um ABC em 2 dias por semana não é um ABC, é outra
  //  coisa, e o app avisa quando a conta não fecha.
  // ══════════════════════════════════════════════════════════════════════

  var DIVISOES = [
    {
      id: 'fullbody',
      nome: 'Corpo inteiro',
      desc: 'Tudo em cada treino. O melhor começo para quem está voltando ou nunca treinou: cada músculo é estimulado 2 a 3 vezes por semana.',
      nivel: 'iniciante',
      freq: 3,
      dias: [1, 3, 5],
      emoji: '🟢',
      sessoes: [
        { chave: 'A', nome: 'Corpo inteiro A', grupos: ['pernas', 'peito', 'costas', 'ombros', 'abdomen'], ex: [
          ['agachamento-livre', 3, '10'], ['supino-reto-halter', 3, '10'], ['remada-curvada', 3, '10'],
          ['desenvolvimento-halt', 3, '12'], ['prancha', 3, '30s'] ] },
        { chave: 'B', nome: 'Corpo inteiro B', grupos: ['pernas', 'costas', 'peito', 'biceps', 'triceps'], ex: [
          ['leg-press', 3, '12'], ['puxada-frente', 3, '10'], ['supino-inclinado-halt', 3, '10'],
          ['rosca-alternada', 3, '12'], ['triceps-corda', 3, '12'], ['abdominal-supra', 3, '15'] ] }
      ]
    },
    {
      id: 'upperlower',
      nome: 'Superior / Inferior',
      desc: 'Metade de cima, metade de baixo. Quatro treinos por semana com dois estímulos por músculo — a divisão com melhor relação resultado/tempo para intermediário.',
      nivel: 'intermediário',
      freq: 4,
      dias: [1, 2, 4, 5],
      emoji: '🔵',
      sessoes: [
        { chave: 'A', nome: 'Superior', grupos: ['peito', 'costas', 'ombros', 'biceps', 'triceps'], ex: [
          ['supino-reto', 4, '8-10'], ['remada-curvada', 4, '8-10'], ['desenvolvimento-halt', 3, '10-12'],
          ['puxada-frente', 3, '10-12'], ['rosca-direta', 3, '12'], ['triceps-corda', 3, '12'] ] },
        { chave: 'B', nome: 'Inferior', grupos: ['pernas', 'gluteos', 'panturrilha', 'abdomen'], ex: [
          ['agachamento-livre', 4, '8-10'], ['stiff', 3, '10'], ['leg-press', 3, '12'],
          ['cadeira-extensora', 3, '12-15'], ['mesa-flexora', 3, '12'], ['panturrilha-pe', 4, '15'],
          ['prancha', 3, '40s'] ] }
      ]
    },
    {
      id: 'abc',
      nome: 'ABC',
      desc: 'A clássica das academias brasileiras. A: empurrar, B: puxar, C: pernas. Roda 3 vezes por semana (1 estímulo) ou 6 (2 estímulos).',
      nivel: 'intermediário',
      freq: 3,
      dias: [1, 3, 5],
      emoji: '🟣',
      sessoes: [
        { chave: 'A', nome: 'Peito, ombro e tríceps', grupos: ['peito', 'ombros', 'triceps'], ex: [
          ['supino-reto', 4, '8-10'], ['supino-inclinado-halt', 3, '10'], ['crossover', 3, '12'],
          ['desenvolvimento-halt', 3, '10'], ['elevacao-lateral', 3, '12-15'],
          ['triceps-corda', 3, '12'], ['triceps-testa', 3, '10-12'] ] },
        { chave: 'B', nome: 'Costas e bíceps', grupos: ['costas', 'biceps'], ex: [
          ['barra-fixa', 4, 'máx'], ['remada-curvada', 4, '8-10'], ['puxada-frente', 3, '10-12'],
          ['remada-baixa', 3, '12'], ['rosca-direta', 3, '10-12'], ['rosca-martelo', 3, '12'] ] },
        { chave: 'C', nome: 'Pernas e abdômen', grupos: ['pernas', 'gluteos', 'panturrilha', 'abdomen'], ex: [
          ['agachamento-livre', 4, '8-10'], ['leg-press', 4, '12'], ['cadeira-extensora', 3, '12-15'],
          ['mesa-flexora', 3, '12'], ['stiff', 3, '10-12'], ['panturrilha-pe', 4, '15-20'],
          ['abdominal-supra', 3, '15'], ['prancha', 3, '40s'] ] }
      ]
    },
    {
      id: 'abcd',
      nome: 'ABCD',
      desc: 'Quatro treinos, menos volume por sessão e mais atenção por grupo. Boa quando o ABC começou a ficar longo demais.',
      nivel: 'intermediário',
      freq: 4,
      dias: [1, 2, 4, 5],
      emoji: '🟠',
      sessoes: [
        { chave: 'A', nome: 'Peito e tríceps', grupos: ['peito', 'triceps'], ex: [
          ['supino-reto', 4, '8-10'], ['supino-inclinado', 4, '10'], ['voador', 3, '12'],
          ['crossover', 3, '12-15'], ['triceps-testa', 3, '10-12'], ['triceps-corda', 3, '12'] ] },
        { chave: 'B', nome: 'Costas e bíceps', grupos: ['costas', 'biceps'], ex: [
          ['barra-fixa', 4, 'máx'], ['remada-curvada', 4, '8-10'], ['puxada-triangulo', 3, '10-12'],
          ['remada-unilateral', 3, '10'], ['rosca-direta', 3, '10-12'], ['rosca-scott', 3, '12'] ] },
        { chave: 'C', nome: 'Pernas', grupos: ['pernas', 'gluteos', 'panturrilha'], ex: [
          ['agachamento-livre', 4, '8-10'], ['leg-press', 4, '12'], ['cadeira-extensora', 3, '15'],
          ['mesa-flexora', 4, '12'], ['stiff', 3, '10'], ['elevacao-pelvica', 3, '12'],
          ['panturrilha-pe', 4, '15-20'] ] },
        { chave: 'D', nome: 'Ombros e abdômen', grupos: ['ombros', 'abdomen'], ex: [
          ['desenvolvimento-barra', 4, '8-10'], ['elevacao-lateral', 4, '12-15'],
          ['crucifixo-inverso', 3, '12-15'], ['face-pull', 3, '15'], ['encolhimento', 3, '12'],
          ['abdominal-supra', 3, '15'], ['elevacao-pernas', 3, '12'], ['prancha', 3, '45s'] ] }
      ]
    },
    {
      id: 'ppl',
      nome: 'Push / Pull / Legs',
      desc: 'Por padrão de movimento: empurrar, puxar, pernas. Mesma ideia do ABC, com o ombro e o tríceps sempre junto do peito. Roda em 3 ou 6 dias.',
      nivel: 'intermediário',
      freq: 3,
      dias: [1, 3, 5],
      emoji: '🔴',
      sessoes: [
        { chave: 'A', nome: 'Empurrar (push)', grupos: ['peito', 'ombros', 'triceps'], ex: [
          ['supino-reto', 4, '6-8'], ['desenvolvimento-halt', 4, '8-10'], ['supino-inclinado-halt', 3, '10'],
          ['elevacao-lateral', 4, '12-15'], ['triceps-corda', 3, '12'], ['triceps-frances', 3, '12'] ] },
        { chave: 'B', nome: 'Puxar (pull)', grupos: ['costas', 'biceps'], ex: [
          ['terra', 4, '5-6'], ['barra-fixa', 4, 'máx'], ['remada-baixa', 3, '10-12'],
          ['face-pull', 3, '15'], ['rosca-direta', 3, '10'], ['rosca-martelo', 3, '12'] ] },
        { chave: 'C', nome: 'Pernas (legs)', grupos: ['pernas', 'gluteos', 'panturrilha', 'abdomen'], ex: [
          ['agachamento-livre', 4, '6-8'], ['terra-romeno', 4, '8-10'], ['leg-press', 3, '12'],
          ['cadeira-flexora', 3, '12'], ['panturrilha-pe', 4, '15'], ['prancha', 3, '45s'] ] }
      ]
    },
    {
      id: 'abcde',
      nome: 'ABCDE',
      desc: 'Um grupo por dia, cinco dias. Volume alto e sessão curta — só faz sentido para quem já treina há tempo e consegue frequência.',
      nivel: 'avançado',
      freq: 5,
      dias: [1, 2, 3, 4, 5],
      emoji: '⚫',
      sessoes: [
        { chave: 'A', nome: 'Peito', grupos: ['peito'], ex: [
          ['supino-reto', 4, '8-10'], ['supino-inclinado', 4, '8-10'], ['supino-declinado', 3, '10'],
          ['voador', 3, '12'], ['crossover', 3, '15'], ['pullover', 3, '12'] ] },
        { chave: 'B', nome: 'Costas', grupos: ['costas'], ex: [
          ['barra-fixa', 4, 'máx'], ['remada-curvada', 4, '8-10'], ['puxada-frente', 4, '10'],
          ['remada-cavalinho', 3, '10'], ['remada-unilateral', 3, '10'], ['pulldown', 3, '15'] ] },
        { chave: 'C', nome: 'Pernas', grupos: ['pernas', 'gluteos', 'panturrilha'], ex: [
          ['agachamento-livre', 5, '6-10'], ['leg-press', 4, '12'], ['hack', 3, '10'],
          ['cadeira-extensora', 4, '15'], ['mesa-flexora', 4, '12'], ['stiff', 3, '10'],
          ['panturrilha-pe', 5, '15-20'] ] },
        { chave: 'D', nome: 'Ombros', grupos: ['ombros'], ex: [
          ['desenvolvimento-barra', 4, '8-10'], ['arnold', 3, '10'], ['elevacao-lateral', 4, '12-15'],
          ['elevacao-frontal', 3, '12'], ['crucifixo-inverso', 4, '15'], ['encolhimento', 4, '12'] ] },
        { chave: 'E', nome: 'Braços e abdômen', grupos: ['biceps', 'triceps', 'abdomen'], ex: [
          ['rosca-direta', 4, '10'], ['rosca-scott', 3, '12'], ['rosca-martelo', 3, '12'],
          ['triceps-testa', 4, '10'], ['triceps-corda', 3, '12'], ['triceps-banco', 3, 'máx'],
          ['abdominal-supra', 4, '20'], ['prancha', 3, '60s'] ] }
      ]
    },
    {
      id: 'casa',
      nome: 'Em casa, sem equipamento',
      desc: 'Só peso do corpo. Nada de barra, halter ou máquina — dá para fazer na sala, e serve de plano B quando não deu para ir à academia.',
      nivel: 'qualquer',
      freq: 3,
      dias: [1, 3, 5],
      emoji: '🏠',
      sessoes: [
        { chave: 'A', nome: 'Superior em casa', grupos: ['peito', 'costas', 'triceps', 'abdomen'], ex: [
          ['flexao', 4, 'máx'], ['triceps-banco', 3, '12-15'], ['prancha', 3, '40s'],
          ['abdominal-supra', 3, '20'], ['montanhista', 3, '30s'] ] },
        { chave: 'B', nome: 'Inferior em casa', grupos: ['pernas', 'gluteos', 'abdomen'], ex: [
          ['agachamento-corpo', 4, '20'], ['afundo', 3, '12 cada'], ['ponte-gluteo', 3, '15'],
          ['bulgaro', 3, '10 cada'], ['abdominal-bicicleta', 3, '20'] ] },
        { chave: 'C', nome: 'Cardio em casa', grupos: ['cardio', 'abdomen'], ex: [
          ['burpee', 4, '10'], ['polichinelo', 4, '40s'], ['montanhista', 4, '30s'],
          ['pular-corda', 3, '2 min'], ['prancha', 3, '45s'] ] }
      ]
    },
    {
      id: 'cardio-forca',
      nome: 'Cardio + Força',
      desc: 'Alterna um dia de musculação com um de cardio. Para quem treina por saúde e condicionamento, não por volume.',
      nivel: 'qualquer',
      freq: 4,
      dias: [1, 2, 4, 5],
      emoji: '💚',
      sessoes: [
        { chave: 'A', nome: 'Força — corpo inteiro', grupos: ['pernas', 'peito', 'costas', 'ombros'], ex: [
          ['agachamento-livre', 3, '12'], ['supino-reto-halter', 3, '12'], ['remada-curvada', 3, '12'],
          ['desenvolvimento-halt', 3, '12'], ['prancha', 3, '40s'] ] },
        { chave: 'B', nome: 'Cardio', grupos: ['cardio'], ex: [
          ['esteira', 1, '30 min'], ['bicicleta', 1, '15 min'], ['alongamento', 1, '10 min'] ] }
      ]
    },
    {
      id: 'livre',
      nome: 'Monto do zero',
      desc: 'Nenhum treino pronto. Você cria as sessões e escolhe cada exercício.',
      nivel: 'qualquer',
      freq: 3,
      dias: [1, 3, 5],
      emoji: '✏️',
      sessoes: []
    }
  ];

  // ══════════════════════════════════════════════════════════════════════
  //  Objetivos — mudam série e repetição, não o exercício
  // ══════════════════════════════════════════════════════════════════════

  var OBJETIVOS = {
    forca: {
      nome: 'Força',
      desc: 'Carga alta, poucas repetições, descanso longo.',
      reps: '4-6', series: 5, descanso: 180,
      nota: 'Suba a carga quando fechar todas as séries na faixa.'
    },
    hipertrofia: {
      nome: 'Hipertrofia',
      desc: 'O meio-termo: carga média e volume alto. É o padrão dos modelos.',
      reps: null, series: null, descanso: 75,
      nota: 'Suba a carga quando passar do topo da faixa em todas as séries.'
    },
    resistencia: {
      nome: 'Resistência',
      desc: 'Carga baixa, muitas repetições, descanso curto.',
      reps: '15-20', series: 3, descanso: 40,
      nota: 'Priorize o ritmo e o descanso curto, não a carga.'
    }
  };

  // ══════════════════════════════════════════════════════════════════════

  var POR_ID = {};
  for (var i = 0; i < EXERCICIOS.length; i++) POR_ID[EXERCICIOS[i].id] = EXERCICIOS[i];

  function exercicioPorId(id) { return POR_ID[id] || null; }
  function divisaoPorId(id) {
    for (var j = 0; j < DIVISOES.length; j++) if (DIVISOES[j].id === id) return DIVISOES[j];
    return null;
  }

  return {
    GRUPOS: GRUPOS,
    EXERCICIOS: EXERCICIOS,
    DIVISOES: DIVISOES,
    OBJETIVOS: OBJETIVOS,
    exercicioPorId: exercicioPorId,
    divisaoPorId: divisaoPorId
  };
});
