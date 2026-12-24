// Hand-made corrections to the Portuguese dictionary data. Everything here is a standard Brazilian form or
// meaning; the reason for each group is in its comment. Verbs are written "v:falar", everything else "casa".
import type { Hand } from './pt-data.ts';
import { GLOSSES, VERB_GLOSSES } from './pt-glosses.ts';

/** Dictionary entries ("pos:word") that would take a common word's count although nobody means them in speech. */
const drop = `
other:é other:foi noun:sim noun:não noun:quê noun:nada noun:mais noun:antes noun:um noun:dois noun:três noun:seis noun:bem noun:pelo noun:menos noun:fora noun:trás noun:si noun:claro noun:tanto noun:todo
other:viu other:digo other:amo other:entendeu other:obrigada other:muita other:quantos other:uns other:boas other:milhões other:basta
noun:acha noun:olha noun:veja noun:adoro noun:aposto adj:aposto noun:anda noun:penso noun:comer noun:viver noun:leva noun:deixa adj:vindo adj:bebido noun:feito noun:suba noun:levante
verb:prazer verb:aquelar verb:amigar verb:cartar
other:acontece other:diabos other:lhes other:poucos other:vezes verb:vamos adj:basto noun:cantar
other:à other:elas noun:meus noun:linda noun:lindo noun:s noun:essa noun:á other:os other:in other:al adj:natal noun:paul noun:jack noun:bob noun:nick noun:henry other:to
noun:mónica noun:sabrina noun:marta noun:grey noun:gray noun:penny noun:amelia noun:mona noun:canada noun:house noun:like noun:boy noun:chan noun:khan noun:are noun:tina noun:cap noun:brick noun:beck noun:brother noun:chi noun:cole noun:cooper noun:chester noun:baseball noun:sub noun:taxi noun:ola
noun:quarta noun:quinta noun:pus noun:frita noun:falsa noun:última noun:solitária other:mo other:ta other:u other:x other:hm other:bé other:ka other:ya other:iá other:pa other:dale other:bolas other:man
verb:finar verb:delir verb:abar verb:ater verb:toar verb:alar verb:gloriar verb:seriar
verb:catar
`;

/** Who gets a spelling that belongs to several words, in percent; "name" is nobody. Only where translations and tagged text get it wrong. */
const share: Record<string, string> = {
  é: 'v:ser 100', foi: 'v:ser 72, v:ir 28', era: 'v:ser 99, era 1', são: 'v:ser 99, são 1', nós: 'nós 99.5, nó 0.5', fui: 'v:ir 55, v:ser 45',
  foram: 'v:ser 60, v:ir 40', fosse: 'v:ser 80, v:ir 20', for: 'v:ser 65, v:ir 35', fomos: 'v:ir 65, v:ser 35', forem: 'v:ser 60, v:ir 40', formos: 'v:ir 60, v:ser 40', fossem: 'v:ser 80, v:ir 20', fora: 'fora 97, v:ser 3',
  preciso: 'v:precisar 88, preciso 12', gosto: 'v:gostar 85, gosto 15', amo: 'v:amar 97, amo 3', ama: 'v:amar 92, ama 8', juro: 'v:jurar 92, juro 8', lamento: 'v:lamentar 85, lamento 15', trabalho: 'trabalho 90, v:trabalhar 10',
  cara: 'cara 88, caro 12', caras: 'cara 90, caro 10', obrigado: 'obrigado 97, v:obrigar 3', obrigada: 'obrigado 97, v:obrigar 3', querida: 'querido 92, v:querer 8', querido: 'querido 92, v:querer 8',
  pare: 'v:parar 99, v:parir 1', parem: 'v:parar 99, v:parir 1', vão: 'v:ir 98, vão 2', vir: 'v:vir 90, v:ver 10', poder: 'v:poder 75, poder 25', saia: 'v:sair 85, saia 15', sente: 'v:sentir 75, v:sentar 25',
  mora: 'v:morar 97, mora 3', mata: 'v:matar 92, mata 8', acorde: 'v:acordar 85, acorde 15', pertence: 'v:pertencer 95, pertence 5', vale: 'v:valer 80, vale 20', viva: 'v:viver 45, viva 15, vivo 40',
  a: 'o 87, a 13', as: 'o 100', ser: 'v:ser 99, ser 1', vamos: 'v:ir 55, vamos 45', todos: 'todos 60, todo 40', desse: 'desse 97, v:dar 3', deste: 'deste 99, v:dar 1', desses: 'desse 99, v:dar 1',
  morto: 'morto 85, v:matar 10, v:morrer 5', mortos: 'morto 85, v:matar 10, v:morrer 5', morta: 'morto 85, v:matar 10, v:morrer 5', mortas: 'morto 85, v:matar 10, v:morrer 5',
  graças: 'graças 80, graça 20', surpresa: 'surpresa 85, surpreso 15', olhada: 'olhada 97, v:olhar 3', olhar: 'v:olhar 85, olhar 15', monte: 'monte 92, v:montar 8',
  esquerda: 'esquerda 85, esquerdo 15', dito: 'v:dizer 95, dito 5', longa: 'longo 97, longa 3', interesse: 'interesse 85, v:interessar 15',
  orgulho: 'orgulho 90, v:orgulhar 10', dever: 'v:dever 80, dever 20', ouvidos: 'ouvido 90, v:ouvir 10', ouvido: 'v:ouvir 80, ouvido 20', jantar: 'jantar 75, v:jantar 25',
  tá: 'tá 100', tô: 'tô 100', tava: 'tava 100',
  vindo: 'bem-vindo 75, v:vir 25', vinda: 'bem-vindo 80, v:vir 20', vindos: 'bem-vindo 90, v:vir 10', vindas: 'bem-vindo 90, v:vir 10',
  segunda: 'segundo 55, segunda-feira 45', terça: 'terça-feira 100', quarta: 'quarta-feira 65, quarto 35', quinta: 'quinta-feira 85, quinto 15', sexta: 'sexta-feira 95, sexto 5', feira: 'feira 20, name 80',
};

const without: Record<string, string> = {
  // he, she and they, or you and you all, are separate words to a learner.
  ele: 'ela eles elas', você: 'vocês',
  // Clipped speech forms (tive for estive, tá for está) would take other words' counts; tá, tô and tava have cards of their own.
  'v:estar': '/^(?!est)/',
};

const forms: Record<string, string> = {
  eles: 'elas:fp', garota: 'garotinha:dim garotinhas:dim',
  // The word counts split at hyphens, so "segunda-feira" was counted as segunda and feira. In speech the short form
  // is common too ("até segunda"). "Bem-vindo" was counted as bem and vindo; on its own vindo is a form of vir.
  'segunda-feira': 'segunda:short', 'terça-feira': 'terça:short', 'quarta-feira': 'quarta:short', 'quinta-feira': 'quinta:short', 'sexta-feira': 'sexta:short',
  'bem-vindo': 'vindo:counted vinda:counted vindos:counted vindas:counted',
};

const table = (text: string, prefix = ''): Record<string, string> =>
  Object.fromEntries(text.trim().split('\n').map((line) => [prefix + line.slice(0, line.indexOf(':')), line.slice(line.indexOf(':') + 2)]));

/** What a contraction is made of, shown on its card. */
export const MADE_OF: Record<string, string> = table(`
do: de + o
no: em + o
ao: a + o
pelo: por + o
pro: pra + o
num: em + um
dum: de + um
dele: de + ele
nele: em + ele
desse: de + esse
deste: de + este
daquele: de + aquele
nesse: em + esse
neste: em + este
naquele: em + aquele
àquele: a + aquele
disso: de + isso
disto: de + isto
daquilo: de + aquilo
nisso: em + isso
nisto: em + isto
naquilo: em + aquilo
daqui: de + aqui
daí: de + aí
dali: de + ali
aonde: a + onde
noutro: em + outro
comigo: com + mim
contigo: com + ti
conosco: com + nós
consigo: com + si
né: não + é
`);

export const HAND: Hand = {
  drop: drop.trim().split(/\s+/), share, without, forms, gender: {},
  gloss: { ...table(VERB_GLOSSES, 'v:'), ...table(GLOSSES) },
  // Plural or feminine in nearly every use, or always written with a capital.
  show: { deus: 'Deus', vário: 'vários', grávido: 'grávida', natal: 'Natal', jesus: 'Jesus' },
  examplesWith: {},
  extra: [
    // The dictionary files these under bom, mau, grande and pequeno, but they are among the commonest words.
    { word: 'melhor', pos: 'adj', gloss: 'better; best', forms: 'melhores:pl' },
    { word: 'pior', pos: 'adj', gloss: 'worse; worst', forms: 'piores:pl' },
    { word: 'péssimo', pos: 'adj', gloss: 'terrible; awful', forms: 'péssima:fs péssimos:mp péssimas:fp' },
    { word: 'natal', pos: 'noun', gender: 'm', gloss: 'Christmas' },
    // How está, estou and estava are really said; subtitles write them too (tá is in the dictionary).
    { word: 'tô', pos: 'other', kind: 'intj', gloss: 'I am (short for estou)' },
    { word: 'tava', pos: 'other', kind: 'intj', gloss: 'was, were (short for estava)', forms: 'tavam:pl' },
  ],
};
