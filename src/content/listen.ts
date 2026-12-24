// The Listen page: songs, and shows, channels and podcasts made for learners, per language. Each pick
// comes from a learner guide in SOURCES (checked 2026-12-07; Portuguese 2026-12-23); the "why" is a short paraphrase of that
// guide's reason. Titles and names only: no lyrics. Links open a search outside the app (YouTube, or the
// web for podcasts), so the app itself fetches nothing.

export const SOURCES = {
  'fluentu-pt-songs': { name: 'FluentU: Learn Portuguese with songs', url: 'https://www.fluentu.com/blog/portuguese/learn-portuguese-songs/' },
  'culturetrip-pt-songs': { name: 'Culture Trip: Portuguese pop songs that will help you learn Portuguese', url: 'https://theculturetrip.com/south-america/brazil/articles/portuguese-pop-songs-that-will-help-you-learn-portuguese' },
  'speechling-pt-songs': { name: 'Speechling: 10 Brazilian songs to learn Portuguese (2020)', url: 'https://speechling.com/blog/top-10-brazilian-songs-to-help-you-to-learn-portuguese-through-music' },
  'lyricfluent-pt-songs': { name: 'Lyric Fluent: Portuguese songs for beginners', url: 'https://lyricfluent.com/blog/beginner_song_recommendations/learn_portuguese_through_songs_for_beginners' },
  'refold-pt': { name: 'Refold: Portuguese resources', url: 'https://refold.la/resources/portuguese' },
  'fluentu-pt-youtube': { name: 'FluentU: Portuguese YouTube channels', url: 'https://www.fluentu.com/blog/portuguese/learn-portuguese-videos/' },
  'fluentu-pt-cartoons': { name: 'FluentU: Learn Portuguese with cartoons', url: 'https://www.fluentu.com/blog/portuguese/learn-portuguese-cartoons/' },
  'lingopie-pt-kids': { name: 'Lingopie: best kids’ shows to learn Portuguese', url: 'https://lingopie.com/blog/best-kids-shows-to-learn-portuguese/' },
  'fluentu-pt-tv': { name: 'FluentU: Portuguese TV shows', url: 'https://www.fluentu.com/blog/portuguese/learn-portuguese-tv-shows/' },
  'rbth-songs': { name: 'Russia Beyond: 12 best songs for learning Russian (2020)', url: 'https://www.rbth.com/education/332628-songs-learning-russian' },
  'fluentu-ru-songs': { name: 'FluentU: Learn Russian with music, 15 easy songs', url: 'https://www.fluentu.com/blog/russian/learn-russian-with-music/' },
  'storylearning-ru': { name: 'StoryLearning: Russian YouTube channels', url: 'https://storylearning.com/learn/russian/russian-tips/russian-youtube-channels' },
  'refold-ru': { name: 'Refold: Russian resources', url: 'https://refold.la/resources/russian' },
  'alr-comprehensible-ru': { name: 'All Language Resources: Comprehensible Russian', url: 'https://www.alllanguageresources.com/recommends/comprehensible-russian/' },
  'easy-russian': { name: 'Easy Languages: Easy Russian', url: 'https://easy-languages.org/easy-russian' },
  'lingopie-ru-cartoons': { name: 'Lingopie: Russian kids’ cartoons to learn Russian', url: 'https://lingopie.com/blog/russian-kids-cartoons-to-learn-russian/' },
  'coto-ja-songs': { name: 'Coto Academy: J-pop songs to learn Japanese', url: 'https://cotoacademy.com/top-10-j-pop-group-songs-learn-japanese/' },
  'fluentu-ja-songs': { name: 'FluentU: Learn Japanese with music', url: 'https://www.fluentu.com/blog/japanese/learn-japanese-with-music/' },
  'lingopie-ja-songs': { name: 'Lingopie: Japanese karaoke songs for learning Japanese', url: 'https://lingopie.com/blog/japanese-karaoke-songs/' },
  'tofugu-db': { name: 'Tofugu: Japanese learning resources database', url: 'https://www.tofugu.com/japanese-learning-resources-database/' },
  'goeast-zh-songs': { name: 'GoEast Mandarin: Mandarin songs to learn Chinese', url: 'https://goeastmandarin.com/mandarin-songs-to-learn-chinese/' },
  'hacking-zh-songs': { name: 'Hacking Chinese: 12 songs to learn Chinese (2012)', url: 'https://www.hackingchinese.com/12-songs-to-learn-chinese-and-expand-your-horizons/' },
  'fluentu-zh-songs': { name: 'FluentU: Learn Chinese with songs', url: 'https://www.fluentu.com/blog/chinese/learn-chinese-with-songs/' },
  'hacking-zh-youtube': { name: 'Hacking Chinese: the best YouTube channels for learning Chinese', url: 'https://www.hackingchinese.com/the-best-youtube-channels-for-learning-chinese/' },
  'italki-zh-cartoons': { name: 'italki: Chinese cartoons for kids', url: 'https://www.italki.com/en/blog/chinese-cartoons-for-kids' },
  'fluentu-zh-cartoons': { name: 'FluentU: Chinese cartoon TV shows for learners', url: 'https://www.fluentu.com/blog/chinese/learn-chinese-cartoons/' },
} as const satisfies Record<string, { name: string; url: string }>;

export type SourceId = keyof typeof SOURCES;
export type PickKind = 'song' | 'youtube' | 'podcast' | 'cartoon' | 'series';

export interface Pick {
  /** As the language writes it. */
  title: string;
  /** English title, or what it is. */
  en?: string;
  by: string;
  year?: number;
  kind: PickKind;
  /** Why it suits a learner: a short paraphrase of the source. */
  why: string;
  src: SourceId;
  /** Search words, when "by title" isn't the best search. */
  q?: string;
}

export interface ListenList {
  songs: Pick[];
  watch: Pick[];
}

export const LISTEN: Record<string, ListenList> = {
  pt: {
    songs: [
      { title: 'Chiclete com Banana', en: 'Chewing gum with banana', by: 'Gilberto Gil', kind: 'song', why: 'Slow and very clearly sung: a good first one.', src: 'fluentu-pt-songs' },
      { title: 'Mas que Nada', en: 'No way', by: 'Jorge Ben Jor', kind: 'song', why: 'Sung fairly slowly; the present tense and everyday expressions.', src: 'culturetrip-pt-songs' },
      { title: 'Boa Sorte', en: 'Good luck', by: 'Vanessa da Mata & Ben Harper', kind: 'song', why: 'He sings her Portuguese lines back in English, almost word for word.', src: 'lyricfluent-pt-songs' },
      { title: 'Já Sei Namorar', en: 'I already know how to date', by: 'Tribalistas', kind: 'song', why: 'Everyday verbs; picked for beginners.', src: 'speechling-pt-songs' },
      { title: 'Vou Deixar', en: 'I’m going to let you', by: 'Paula Lima', kind: 'song', why: 'Simple lyrics built on vou + verb.', src: 'fluentu-pt-songs' },
      { title: 'Monomania', by: 'Clarice Falcão', kind: 'song', why: 'A funny little story about singing the same thing again and again. Beginner.', src: 'lyricfluent-pt-songs' },
      { title: 'Deixa Acontecer', en: 'Let it happen', by: 'Grupo Revelação', kind: 'song', why: 'Samba with a chorus that says one thing and repeats it. Beginner.', src: 'lyricfluent-pt-songs' },
      { title: 'Chuá Tchibum', en: 'Splish splash', by: 'Mundo Bita', kind: 'song', why: 'A children’s song about a day at the beach. Beginner.', src: 'lyricfluent-pt-songs' },
      { title: 'Burguesinha', en: 'Little rich girl', by: 'Seu Jorge', kind: 'song', why: 'A simple description of someone’s day.', src: 'fluentu-pt-songs' },
      { title: 'Chega de Saudade', en: 'No more longing', by: 'João Gilberto', kind: 'song', why: 'Bossa nova with lots of repetition and small words in -inho.', src: 'fluentu-pt-songs' },
    ],
    watch: [
      { title: 'Immerse in Portuguese', by: 'YouTube channel', kind: 'youtube', why: 'Easy Brazilian Portuguese to follow from the very start.', src: 'refold-pt', q: 'Immerse in Portuguese' },
      { title: 'Speaking Brazilian Language School', by: 'Virginia Langhammer', kind: 'youtube', why: 'Many videos in Portuguese with subtitles in both languages. Beginner to intermediate.', src: 'fluentu-pt-youtube', q: 'Speaking Brazilian Language School' },
      { title: 'Bárbara From Brazil', by: 'YouTube channel', kind: 'youtube', why: 'Easy Portuguese with subtitles. Beginner.', src: 'refold-pt', q: 'Bárbara From Brazil Portuguese' },
      { title: 'Turma da Mônica', en: 'Monica and Friends', by: 'cartoon', kind: 'cartoon', why: 'Simple, clear language and everyday life in Brazil. Beginner.', src: 'lingopie-pt-kids', q: 'Turma da Mônica' },
      { title: 'BookBox', en: 'animated stories', by: 'YouTube channel', kind: 'cartoon', why: 'Short fables with Portuguese subtitles to read along.', src: 'fluentu-pt-cartoons', q: 'BookBox português brasileiro' },
      { title: 'Peppa Pig', en: 'in Portuguese', by: 'cartoon', kind: 'cartoon', why: 'Simple words, and the pictures show what you miss.', src: 'fluentu-pt-youtube', q: 'Peppa Pig português Brasil' },
      { title: 'O Show da Luna', en: 'Earth to Luna!', by: 'cartoon', kind: 'cartoon', why: 'A girl who asks why about everything: a science question each time.', src: 'fluentu-pt-cartoons', q: 'O Show da Luna' },
      { title: 'Fala Gringo', by: 'podcast', kind: 'podcast', why: 'All in Brazilian Portuguese, made for learners. Intermediate.', src: 'refold-pt', q: 'Fala Gringo Portuguese' },
      { title: '3%', by: 'TV series', kind: 'series', why: 'For later: a thriller full of Brazilian slang.', src: 'fluentu-pt-tv', q: '3% série Netflix trailer' },
    ],
  },
  ru: {
    songs: [
      { title: 'В лесу родилась ёлочка', en: 'A little fir tree was born in the forest', by: 'New Year song', kind: 'song', why: 'Slow and sung very clearly: easy to follow and sing along.', src: 'fluentu-ru-songs', q: 'В лесу родилась ёлочка песня' },
      { title: 'Пусть бегут неуклюже', en: 'Gena the crocodile’s birthday song', by: 'from the cartoon «Чебурашка»', kind: 'song', why: 'Sung at birthdays; teaches how to say happy birthday.', src: 'fluentu-ru-songs', q: 'Пусть бегут неуклюже крокодил Гена' },
      { title: 'Старый отель', en: 'Old hotel', by: 'Жанна Агузарова', year: 1987, kind: 'song', why: 'Very slow, simple lyrics; good for verb endings and noun genders. Beginner.', src: 'rbth-songs' },
      { title: 'Снег идёт', en: 'It’s snowing', by: 'Глюкоза', year: 2005, kind: 'song', why: 'Extremely simple, catchy lyrics that stick.', src: 'rbth-songs' },
      { title: 'Стаканы', en: 'Glasses', by: 'Аквариум', year: 2006, kind: 'song', why: 'Most lines come three times, so it is quick to learn.', src: 'rbth-songs' },
      { title: 'Полковнику никто не пишет', en: 'No one writes to the colonel', by: 'Би-2', year: 2000, kind: 'song', why: 'Slow, with short descriptive phrases: good for building vocabulary.', src: 'rbth-songs' },
      { title: 'Место для шага вперёд', en: 'Room for a step forward', by: 'Кино', year: 1988, kind: 'song', why: 'Full of у меня есть / у меня нет and the genitive.', src: 'rbth-songs' },
      { title: 'У Чёрного моря', en: 'By the Black Sea', by: 'Леонид Утёсов', year: 1951, kind: 'song', why: 'Slow enough to catch the words without pausing.', src: 'rbth-songs' },
      { title: 'Хочешь?', en: 'Do you want…?', by: 'Земфира', kind: 'song', why: 'Repeats «Хочешь…?» over and over: a pattern you will use.', src: 'fluentu-ru-songs' },
      { title: 'Что такое осень', en: 'What is autumn', by: 'ДДТ', kind: 'song', why: 'Words for seasons and weather.', src: 'fluentu-ru-songs' },
    ],
    watch: [
      { title: 'Real Russian Club', en: 'also the Slow Russian podcast', by: 'Daria Molchanova', kind: 'youtube', why: 'Clear lessons on everyday verbs and words; a “zero to fluency” series. Beginner.', src: 'storylearning-ru' },
      { title: 'In Russian From Afar', by: 'Sergey', kind: 'youtube', why: 'Slow stories in Russian with Russian and English subtitles. A2–B1.', src: 'storylearning-ru' },
      { title: 'Comprehensible Russian', by: 'YouTube channel', kind: 'youtube', why: 'Lessons entirely in Russian, kept easy enough to follow. Beginner.', src: 'alr-comprehensible-ru', q: 'Comprehensible Russian' },
      { title: 'Russian Progress', by: 'YouTube channel', kind: 'youtube', why: 'Graded videos made for learners.', src: 'refold-ru', q: 'Russian Progress' },
      { title: 'Russian with Max', by: 'Max', kind: 'podcast', why: 'All in Russian; stops to explain tricky words. Intermediate.', src: 'storylearning-ru', q: 'Russian with Max' },
      { title: 'Easy Russian', by: 'Easy Languages', kind: 'youtube', why: 'Street interviews with Russian and English subtitles; “Super Easy” episodes for beginners.', src: 'easy-russian', q: 'Easy Russian' },
      { title: 'Маша и Медведь', en: 'Masha and the Bear', by: 'cartoon', kind: 'cartoon', why: 'A cartoon built on a Russian folk tale: a way into the culture.', src: 'lingopie-ru-cartoons', q: 'Маша и Медведь' },
      { title: 'Лучше, чем люди', en: 'Better than Us', by: 'TV series', kind: 'series', why: 'For later: a step up to Russian made for Russians.', src: 'refold-ru', q: 'Лучше чем люди сериал' },
    ],
  },
  ja: {
    songs: [
      { title: '上を向いて歩こう', en: 'Sukiyaki', by: '坂本九', year: 1961, kind: 'song', why: 'Simple lyrics; a famous classic.', src: 'coto-ja-songs' },
      { title: '世界に一つだけの花', en: 'The only flower in the world', by: 'SMAP', year: 2003, kind: 'song', why: 'Slow, clear and repetitive, with everyday words. Beginner.', src: 'coto-ja-songs' },
      { title: 'キセキ', en: 'Miracle', by: 'GReeeeN', kind: 'song', why: 'Slow pace and conversational lyrics. Beginner.', src: 'coto-ja-songs' },
      { title: '恋するフォーチュンクッキー', en: 'Fortune cookie in love', by: 'AKB48', year: 2013, kind: 'song', why: 'Easy, sing-song melody and fairly basic lyrics.', src: 'fluentu-ja-songs' },
      { title: 'ナイトダンサー', en: 'Night dancer', by: 'imase', year: 2022, kind: 'song', why: 'Catchy, repetitive and clear; simple phrases. Beginner.', src: 'lingopie-ja-songs' },
      { title: 'すずめ', en: 'Suzume', by: 'RADWIMPS', year: 2022, kind: 'song', why: 'Slow, with clear pronunciation: easy to sing along.', src: 'lingopie-ja-songs' },
      { title: '恋', en: 'Love', by: '星野源', year: 2016, kind: 'song', why: 'Clear everyday expressions and repeated phrases.', src: 'coto-ja-songs' },
      { title: 'まつり', en: 'Festival', by: '藤井風', kind: 'song', why: 'Clear lyrics and a repetitive structure.', src: 'coto-ja-songs' },
      { title: 'Pretender', by: 'Official髭男dism', year: 2019, kind: 'song', why: 'Steady tempo; mixes casual and polite speech. Intermediate.', src: 'coto-ja-songs' },
      { title: 'Lemon', by: '米津玄師', kind: 'song', why: 'Sung slowly enough to catch the words; some harder vocabulary. Advanced.', src: 'coto-ja-songs' },
    ],
    watch: [
      { title: 'Nihongo con Teppei for Beginners', by: 'Teppei', kind: 'podcast', why: 'Short episodes (about 4 minutes), spoken clearly. Beginner.', src: 'tofugu-db', q: 'Nihongo con Teppei for Beginners' },
      { title: 'Slow Japanese by Mochifika', by: 'Mochifika', kind: 'podcast', why: 'Made for listening practice; the early episodes are for beginners.', src: 'tofugu-db', q: 'Slow Japanese Mochifika' },
      { title: 'Comprehensible Japanese', by: 'YouTube channel', kind: 'youtube', why: 'Playlists from complete beginner up, all in easy Japanese.', src: 'tofugu-db', q: 'Comprehensible Japanese' },
      { title: 'Japanese Immersion with Asami', by: 'Asami', kind: 'youtube', why: 'Explains in Japanese only, kept easy enough for beginners.', src: 'tofugu-db', q: 'Japanese Immersion with Asami' },
      { title: 'Japanese with Shun', by: 'Shun', kind: 'youtube', why: 'Videos at your level, and a big back catalogue.', src: 'tofugu-db', q: 'Japanese with Shun' },
      { title: 'しろくまカフェ', en: 'Polar Bear Café', by: 'anime', kind: 'cartoon', why: 'Slow, clear conversations; casual speech, so not quite textbook Japanese.', src: 'tofugu-db', q: 'しろくまカフェ' },
    ],
  },
  zh: {
    songs: [
      { title: '月亮代表我的心', en: 'The moon represents my heart', by: '邓丽君', year: 1977, kind: 'song', why: 'A slow classic, sung in clear Putonghua.', src: 'goeast-zh-songs' },
      { title: '朋友', en: 'Friends', by: '周华健', kind: 'song', why: 'Slow tempo and basic words.', src: 'goeast-zh-songs' },
      { title: '后来', en: 'Later', by: '刘若英', kind: 'song', why: 'Soft, with very clear pronunciation.', src: 'goeast-zh-songs' },
      { title: '十年', en: 'Ten years', by: '陈奕迅', kind: 'song', why: 'Clear pronunciation; good for singing along.', src: 'hacking-zh-songs' },
      { title: '老鼠爱大米', en: 'The mouse loves rice', by: '杨臣刚', year: 2004, kind: 'song', why: 'Nearly every word is in the HSK lists.', src: 'goeast-zh-songs' },
      { title: '小苹果', en: 'Little apple', by: '筷子兄弟', kind: 'song', why: 'Catchy, with clearly sung words.', src: 'goeast-zh-songs' },
      { title: '滴答', en: 'Tick tock', by: '侃侃', kind: 'song', why: 'Simple in every way.', src: 'hacking-zh-songs' },
      { title: '家家酒', en: 'Playing house', by: '家家', year: 2017, kind: 'song', why: 'Slow enough for beginners.', src: 'fluentu-zh-songs' },
      { title: '对不起我的中文不好', en: 'Sorry, my Chinese is not good', by: 'Transition', kind: 'song', why: 'A song about learning Chinese: pronunciation and making friends.', src: 'goeast-zh-songs' },
      { title: '数鸭子', en: 'Counting ducks', by: 'children’s song', kind: 'song', why: 'The cartoon video with Chinese subtitles makes it easy to follow.', src: 'goeast-zh-songs', q: '数鸭子 儿歌' },
    ],
    watch: [
      { title: 'Lazy Chinese', by: 'YouTube channel', kind: 'youtube', why: 'Chinese-only and beginner-friendly, from the very start.', src: 'hacking-zh-youtube', q: 'Lazy Chinese' },
      { title: 'BlaBla Chinese', by: 'YouTube channel', kind: 'youtube', why: 'Clear, slow speech with pictures that carry the meaning. Absolute beginner.', src: 'hacking-zh-youtube', q: 'BlaBla Chinese' },
      { title: '小猪佩奇', en: 'Peppa Pig in Mandarin', by: 'cartoon', kind: 'cartoon', why: 'Slow, clear and about daily life; a good first show even for adults.', src: 'italki-zh-cartoons', q: '小猪佩奇 中文' },
      { title: 'Mandarin Corner', by: 'YouTube channel', kind: 'youtube', why: 'For when you reach intermediate (B1–B2).', src: 'hacking-zh-youtube', q: 'Mandarin Corner' },
      { title: '喜羊羊与灰太狼', en: 'Pleasant Goat and Big Big Wolf', by: 'cartoon', kind: 'cartoon', why: 'A classic with Chinese subtitles; for after a year or two of study.', src: 'fluentu-zh-cartoons', q: '喜羊羊与灰太狼' },
    ],
  },
};

/** A search for the pick, opened outside the app: YouTube, or the web for podcasts. */
export function pickLink(p: Pick): string {
  const q = p.q ?? `${p.by} ${p.title}`;
  return p.kind === 'podcast'
    ? `https://duckduckgo.com/?q=${encodeURIComponent(`${q} podcast`)}`
    : `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`;
}
