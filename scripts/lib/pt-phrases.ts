// Set phrases worth a card of their own, because the words alone don't give the meaning ("tudo bem", "de repente",
// "com licença"). Every phrase is in the dictionary data and in real sentences; the build checks both and puts the
// most used ones first. The short meanings are hand-written (AI-written; see the review list).
export const PHRASES: [text: string, gloss: string][] = `
por que: why (in a question)
por favor: please
um pouco: a little; a bit
em casa: at home
mais de: more than
de novo: again
à noite: at night; in the evening
para casa: home (going there)
depois de: after
uma vez: once
cerca de: about; around
como se: as if
por isso: that's why; so
para que: so that
de volta: back
assim que: as soon as
por que não: why not
pelo menos: at least
às vezes: sometimes
café da manhã: breakfast
nunca mais: never again
de vez em quando: once in a while
mais tarde: later
e se: what if
em breve: soon
de acordo com: according to
de acordo: agreed; in agreement
na verdade: actually; in fact
está bem: all right; OK
desde que: since; as long as
sinto muito: I'm sorry (for you, about that)
em cima: on top; up there
mesmo que: even if
no entanto: however
até que: until
o tempo todo: all the time
não importa: it doesn't matter
de nada: you're welcome
cada vez mais: more and more
fim de semana: weekend
na hora: on time; right away
perto de: near; close to
apesar de: in spite of; despite
de repente: suddenly
por cento: percent
tudo bem: all right; how are you?
quanto a: as for
dentro de: inside; within (a time)
ao mesmo tempo: at the same time
ao lado: next to it; next door
em vez de: instead of
não se preocupe: don't worry
prestes a: about to
de verdade: for real; real
eu te amo: I love you
dever de casa: homework
no momento: at the moment
por exemplo: for example
que tal: how about
à medida que: as (one thing changes with another)
além de: besides; beyond
a fim de: in order to; in the mood for
para sempre: forever
através de: through
quer dizer: I mean; that is
fora de: out of; outside
ensino médio: high school
um monte: a lot; a bunch
ao redor: around
a pé: on foot
com certeza: for sure; definitely
atrás de: behind; after
sempre que: whenever
algum dia: someday
a partir de: from (that point on)
nem mesmo: not even
a caminho: on the way
daqui a: in (an hour, two days) from now
por acaso: by chance
já que: since; given that
dor de cabeça: headache
agora mesmo: right now
ainda bem: good thing; thank goodness
assim como: just like; as well as
mais ou menos: more or less; so-so
quanto custa: how much does it cost
hoje em dia: nowadays
bom dia: good morning
a não ser que: unless
a menos que: unless
com licença: excuse me (letting you through, asking to leave)
boa noite: good evening; good night
boa tarde: good afternoon
de propósito: on purpose
em geral: in general
agora que: now that
por causa de: because of
desde então: since then
sala de estar: living room
cartão de crédito: credit card
à venda: for sale
acima de: above
tempo livre: free time
à vontade: at ease; make yourself at home
nada a ver: nothing to do with it
ou seja: in other words
à frente: ahead; in front
de cor: by heart
mesmo se: even if
mesmo assim: even so
ao menos: at least
em vão: in vain
de graça: for free
carteira de motorista: driver's license
devido a: due to
em seguida: right after; next
para baixo: down
para cima: up
graças a: thanks to
ponto de ônibus: bus stop
quem sabe: who knows; maybe
sem dúvida: without a doubt
de olho: keeping an eye on
ao contrário: the other way round; on the contrary
a propósito: by the way
por enquanto: for now
ponto de vista: point of view
de qualquer forma: anyway
que horas são: what time is it
por perto: nearby
por aí: around; out there
depois de amanhã: the day after tomorrow
em voz alta: out loud
de jeito nenhum: no way
meia hora: half an hour
ainda assim: still; even so
em primeiro lugar: first of all
do nada: out of nowhere
acima de tudo: above all
no máximo: at most
animal de estimação: pet
pôr do sol: sunset
mais cedo ou mais tarde: sooner or later
óculos de sol: sunglasses
ao ar livre: outdoors
ar condicionado: air conditioning
vamos lá: come on; let's go
meu deus: my God
boa sorte: good luck
na minha opinião: in my opinion
era uma vez: once upon a time
daqui a pouco: in a little while
de agora em diante: from now on
feliz aniversário: happy birthday
e aí: what's up?; so?
por fim: finally
sem querer: by accident; without meaning to
muito prazer: nice to meet you
que nem: just like
mal posso esperar: I can't wait
tomara que: I hope that
com o tempo: with time
de qualquer maneira: anyway
dia a dia: everyday life
graças a deus: thank God
sem problemas: no problem
acho que sim: I think so
tanto faz: whatever; it's all the same to me
e daí: so what?
pois é: yeah; I know
afinal de contas: after all
de uma vez por todas: once and for all
por outro lado: on the other hand
o que foi: what's wrong?
junto com: together with
em torno de: around
por volta de: around (a time)
ano que vem: next year
cinto de segurança: seat belt
máquina de lavar: washing machine
hora extra: overtime
papel higiênico: toilet paper
perda de tempo: waste of time
`.trim().split('\n').map((line) => {
  const at = line.indexOf(': ');
  return [line.slice(0, at), line.slice(at + 2)] as [string, string];
});

/** Phrase k (0-based) is taught no earlier than word PHRASE_SPACING × k, and after the words in it. */
export const PHRASE_SPACING = 8;
