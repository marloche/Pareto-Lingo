# Data sources and licenses

Every piece of language data in this repo, where it comes from, and its license. The Portuguese and Russian packs (`public/packs/pt/`, `public/packs/ru/`) are derived works of CC BY-SA 4.0 sources, so **each pack as a whole is CC BY-SA 4.0**. Each pack also lists its sources inside the file (`sources`), and the app shows them under Settings → Sources & licenses.

Raw downloads live in `data/raw/` (git-ignored). The fetch scripts pin each source to a fixed version, so rebuilding gives the same pack and the same item IDs.

## Portuguese (Brazilian)

| Source | What we use | License | Version pinned |
|---|---|---|---|
| [FrequencyWords](https://github.com/hermitdave/FrequencyWords) by Hermit Dave, built from [OpenSubtitles](https://www.opensubtitles.org) 2018 | `content/2018/pt_br/pt_br_full.txt`: how often each spelling appears in Brazilian film and TV subtitles (426 million words) | Content CC BY-SA 4.0 (code MIT) | commit `525f9b5` |
| [Wiktionary](https://en.wiktionary.org) (English edition), extracted by [Kaikki.org](https://kaikki.org/dictionary/Portuguese/) with wiktextract | dictionary words, every form, gender, pronunciation, English meanings | CC BY-SA 4.0 (also GFDL) | extract of 2026-12-23, sha256 `0db87ddd…4014480` |
| [Tatoeba](https://tatoeba.org) | `por` and `eng` sentences and the links between them: example sentences and translations | CC BY 2.0 FR | export of 2026-12-23, recorded in `data/raw/pt/fetched.json` |
| [UD Portuguese-GSD](https://github.com/UniversalDependencies/UD_Portuguese-GSD) | counts only: which word a shared spelling usually is (*foi*: ser or ir?) | CC BY-SA 4.0 | commit `58dccb5` |
| [UD Portuguese-Porttinari](https://github.com/UniversalDependencies/UD_Portuguese-Porttinari) | counts only, as above | CC BY 4.0 | commit `36e089f` |
| [Wikimedia Commons](https://commons.wikimedia.org/wiki/Category:Lingua_Libre_pronunciation-por), most recorded with Lingua Libre | 240 of the 300 most common words, spoken by Brazilians: 180 by Juliano P. Junho, 56 by JnpoJuwan, 4 by others | per file: CC BY-SA 4.0 or CC0 | every file, speaker and license in `public/audio/pt/credits.txt` and `scripts/lib/pt-word-audio.json` |
| [Storybooks Brasil](https://global-asp.github.io/storybooks-brasil/) (Global Storybooks), stories from [African Storybook](https://africanstorybook.org) | 29 stories: Portuguese text, English text, pictures, narration by Alfredo Ferreira | per story: CC BY 3.0 or CC BY 4.0 | text commit `cb52c0b`, pictures commit `0df4097`; authors, illustrators and translators in `public/stories/pt/` and at the end of each story |
| Pareto-Lingo hand tables (`scripts/lib/pt-extras.ts`, `pt-glosses.ts`, `pt-phrases.ts`, `pt-grammar.ts`, `pt-sounds.ts`) | see below | CC BY-SA 4.0 | this repo |

Kaikki.org asks to be cited as: Tatu Ylonen, "Wiktextract: Wiktionary as Machine-Readable Structured Data", Proceedings of LREC 2022, pp. 1317–1325.

### How the sources are changed
- **Frequency per dictionary word.** Each spelling's count goes to the Wiktionary word(s) that have it as a form. A spelling shared by several words is split by three kinds of evidence: how the two tagged corpora label it, how Tatoeba's translations render it, and how common each word's own forms are. 95.3% of the subtitle words are matched; most of the rest are names.
- **Meanings.** The dictionary's meanings are shortened and put in the order that real translations use them. 1,278 common words have a hand-written meaning instead (below).
- **Example sentences.** For each word, the build picks the Tatoeba sentence with the fewest words the learner hasn't met yet, whose translation uses a meaning shown on the card. Sentences that only fit European Portuguese are ranked down. The examples for *o*, *um* and *no* must show them before a noun. Each example keeps its Tatoeba IDs, as in the Russian pack.
- **Forms** (`forms.json`): every spelling of every pack word and 1,079 verb tables, straight from Wiktionary, for search, the reader and the drills.
- **Recordings** are trimmed, evened out in loudness and converted to small mono .m4a files. Commons limits large downloads, so only the 300 most common words were asked for; the device's voice reads the rest. Files without a clear author are left out.
- **Stories** keep their text and pictures; the narration is evened out in loudness and converted to small mono .m4a files. The 11 stories licensed for non-commercial use only (CC BY-NC) are left out.

### Hand tables
Written for this project and released under CC BY-SA 4.0. They hold standard Brazilian Portuguese only, no invented vocabulary; each group says in a comment why it is there. **AI-written, to be reviewed by the owner:** the 1,278 short meanings, the 183 phrase meanings, the 40 grammar notes and the 24 sound hints. The words, phrases and example sentences themselves come from the sources above.

## Russian

| Source | What we use | License | Version pinned |
|---|---|---|---|
| [FrequencyWords](https://github.com/hermitdave/FrequencyWords) by Hermit Dave, built from [OpenSubtitles](https://www.opensubtitles.org) 2018 | `content/2018/ru/ru_full.txt`: how often each spelling appears in film and TV subtitles | Content CC BY-SA 4.0 (code MIT) | commit `525f9b5` |
| [OpenRussian.org](https://en.openrussian.org) dictionary data, via [Badestrand/russian-dictionary](https://github.com/Badestrand/russian-dictionary) | `nouns.csv`, `verbs.csv`, `adjectives.csv`, `others.csv`: dictionary forms, stress marks, English meanings, every inflected form, gender, aspect, animacy | CC BY-SA 4.0 | commit `50e210c` |
| [Tatoeba](https://tatoeba.org) | `rus_sentences`, `eng_sentences`, `rus-eng_links`: example sentences and their English translations | CC BY 2.0 FR (some sentences CC0) | the weekly export of the fetch date, recorded in `data/raw/ru/fetched.json` and in the pack's `sources` |
| [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Ru-02-%D0%B1%D1%83%D0%BA%D0%B2%D0%B0-%D0%91.ogg): `Ru-01-буква-А.ogg` … `Ru-33-буква-Я.ogg`, recorded by Cherus | the name of each letter, spoken (converted to mono .m4a with ffmpeg, silence trimmed, volume evened) | CC BY-SA 3.0 | per-file author, license and page in `scripts/lib/ru-letter-audio.json` |
| Pareto-Lingo hand table (`scripts/lib/ru-extras.ts`, `ru-alphabet.ts`, `ru-grammar.ts`) | see below | CC BY-SA 4.0 | this repo |

### How the sources are changed
- **Frequency per dictionary word.** FrequencyWords counts spellings (я, меня and мне are separate rows). Each spelling's count is credited to the OpenRussian word(s) that have it as a form; when a spelling belongs to several words, it is split by how often each word's unambiguous forms appear. Coverage is the sum of the credited shares.
- **Example sentences.** For each word, the build picks the Tatoeba sentence with the fewest words the learner hasn't met yet, and adds stress marks (and ё) to every word whose stress is unambiguous. Each example keeps its Tatoeba IDs in `src` (`tatoeba:<Russian id>/<English id>`), so it can be traced and credited: `https://tatoeba.org/sentences/show/<id>`.
- **Glosses.** English meanings are cut to at most four short senses.

`public/packs/ru/forms.json` (built by `scripts/build-ru-forms.ts`) lists every form of every pack word, from the same OpenRussian files, for search, the reader and the drills.

### Hand table
Written for this project and released under CC BY-SA 4.0. It holds only standard textbook facts about very common words, each added to fix a gap or error the build report showed. Nothing here is invented vocabulary.
- **Missing forms:** pronoun forms after prepositions and in the instrumental (него, ней, ними, мной…), the future of быть (буду, будешь…), наш / ваш, case forms of один, два, три, оба, никто, кто-то, что-то.
- **Better English** for very common words whose dictionary gloss misleads a beginner (a grammar label, or a rare sense listed first).
- **Data fixes:** removing duplicate or mis-tagged entries that took counts from the real word (a noun «перед» meaning "before", a noun «рада» meaning "glad", «ага» as "cane toad"…), removing names that look like dictionary words (Генри "henry", Боб "bean"…), capitalising proper nouns written in lowercase, and requiring есть "there is" examples to be the «у меня есть» kind so they aren't "to eat".
- **Alphabet hints:** the sound of each of the 33 letters, in English terms. The "Sound" button has the device voice say a consonant before а (ба), й after а (ай), and vowels on their own; ъ and ь have no sound. No recording of bare letter sounds exists as a full set (Commons has two), so none is used.
- **Letter example words:** picked by the build, not by hand: the most frequent pack word (a noun first, then a verb) with the letter at the start, in the middle and at the end.
- **Grammar notes:** the titles and explanations of the 28 grammar patterns are AI-written and reviewed by the owner. Their example sentences come from Tatoeba, as above.

## Japanese and Chinese starter packs

Each is the 20 most frequent words, with reading, meaning and two example sentences; no script primer or grammar yet. Built by `scripts/build-stub.ts` (`npm run packs:fetch:ja` then `npm run packs:build:ja`, same for `zh`); the human check is `reports/ja-pack.md` and `reports/zh-pack.md`. Both packs are CC BY-SA 4.0.

| Source | License | Used for | Version |
|---|---|---|---|
| [FrequencyWords](https://github.com/hermitdave/FrequencyWords) `2016/ja`, `2018/zh_cn` | CC BY-SA 4.0 | word frequency order | commit `525f9b5` |
| [JMdict](https://www.edrdg.org/wiki/index.php/JMdict-EDICT_Dictionary_Project) (EDRDG), via [jmdict-simplified](https://github.com/scriptin/jmdict-simplified) `jmdict-eng-common` | CC BY-SA 4.0 (EDRDG licence) | Japanese readings, meanings, parts of speech | release `3.6.2+20261116213322` |
| [CC-CEDICT](https://cc-cedict.org/wiki/) (MDBG export) | CC BY-SA 4.0 | Chinese pinyin and meanings | download date (published daily, not versioned) |
| [Tatoeba](https://tatoeba.org) `jpn`, `cmn` + English links | CC BY 2.0 FR | example sentences and translations | download date |

What the build does to them, and why:
- **Japanese word order is rough.** Japanese has no spaces, and FrequencyWords split its subtitles into pieces (い, て, っ are pieces, not words). The build keeps only tokens that are common JMdict words, skips single kana, and a hand list (`scripts/lib/stub-extras.ts`) drops verb stems the splitter cut off (言 of 言う, 行 of 行く) and endings (よう, って, じゃ). The 2016 list is used because the 2018 one dropped most kana words (私 is missing from it). A full Japanese pack needs proper word counts first.
- **Readings with several meanings** (的 de / dí / dì, 私 わたし / あたし) are chosen in the same hand list, each with a reason; the build stops if a word has several readings and no choice.
- **Meanings** are the dictionary's, shortened to fit a card: CC-CEDICT notes and cross-references in brackets are dropped.
- **Sentences** are the shortest Tatoeba sentences where the word stands on its own (not inside a longer dictionary word), with an English translation, and without digits, Latin letters or quotation marks. Chinese sentences with traditional characters are left out, since the pack is simplified Chinese.

## Listen page and daily tips
Hand-picked in `src/content/listen.ts` and `src/content/tips.ts`, checked on 2026-12-07 (Portuguese: 2026-12-23). Song titles, artist and channel names are facts and are listed as such; **no lyrics** are included. Each pick's one-line reason is a short paraphrase of the guide it comes from; the guides are linked on the Listen page.

| Guide | Used for |
|---|---|
| [FluentU: Learn Portuguese with songs](https://www.fluentu.com/blog/portuguese/learn-portuguese-songs/) | Portuguese songs |
| [Culture Trip: Portuguese pop songs](https://theculturetrip.com/south-america/brazil/articles/portuguese-pop-songs-that-will-help-you-learn-portuguese) | Portuguese songs (the page refused automated reading; checked through its search result) |
| [Speechling: 10 Brazilian songs](https://speechling.com/blog/top-10-brazilian-songs-to-help-you-to-learn-portuguese-through-music) (2020) | Portuguese songs |
| [Lyric Fluent: Portuguese songs for beginners](https://lyricfluent.com/blog/beginner_song_recommendations/learn_portuguese_through_songs_for_beginners) | Portuguese songs |
| [Refold: Portuguese resources](https://refold.la/resources/portuguese) | Portuguese channels and podcasts |
| [FluentU: Portuguese YouTube channels](https://www.fluentu.com/blog/portuguese/learn-portuguese-videos/) | Portuguese channels |
| [FluentU: Learn Portuguese with cartoons](https://www.fluentu.com/blog/portuguese/learn-portuguese-cartoons/) | Portuguese cartoons |
| [Lingopie: best kids' shows to learn Portuguese](https://lingopie.com/blog/best-kids-shows-to-learn-portuguese/) | Portuguese kids' shows |
| [FluentU: Portuguese TV shows](https://www.fluentu.com/blog/portuguese/learn-portuguese-tv-shows/) | Portuguese TV |
| [Russia Beyond: 12 best songs for learning Russian](https://www.rbth.com/education/332628-songs-learning-russian) (2020) | Russian songs |
| [FluentU: Learn Russian with music](https://www.fluentu.com/blog/russian/learn-russian-with-music/) | Russian songs |
| [StoryLearning: Russian YouTube channels](https://storylearning.com/learn/russian/russian-tips/russian-youtube-channels) | Real Russian Club, In Russian From Afar, Russian with Max |
| [Refold: Russian resources](https://refold.la/resources/russian) | Russian Progress, Лучше, чем люди |
| [All Language Resources: Comprehensible Russian](https://www.alllanguageresources.com/recommends/comprehensible-russian/) | Comprehensible Russian |
| [Easy Languages: Easy Russian](https://easy-languages.org/easy-russian) | Easy Russian |
| [Lingopie: Russian kids' cartoons](https://lingopie.com/blog/russian-kids-cartoons-to-learn-russian/) | Маша и Медведь |
| [Coto Academy: J-pop songs to learn Japanese](https://cotoacademy.com/top-10-j-pop-group-songs-learn-japanese/) | Japanese songs |
| [FluentU: Learn Japanese with music](https://www.fluentu.com/blog/japanese/learn-japanese-with-music/) | Japanese songs |
| [Lingopie: Japanese karaoke songs](https://lingopie.com/blog/japanese-karaoke-songs/) | Japanese songs |
| [Tofugu: Japanese learning resources database](https://www.tofugu.com/japanese-learning-resources-database/) | Japanese podcasts, channels, しろくまカフェ |
| [GoEast Mandarin: Mandarin songs](https://goeastmandarin.com/mandarin-songs-to-learn-chinese/) | Chinese songs |
| [Hacking Chinese: 12 songs](https://www.hackingchinese.com/12-songs-to-learn-chinese-and-expand-your-horizons/) (2012) | Chinese songs |
| [FluentU: Learn Chinese with songs](https://www.fluentu.com/blog/chinese/learn-chinese-with-songs/) | Chinese songs |
| [Hacking Chinese: the best YouTube channels](https://www.hackingchinese.com/the-best-youtube-channels-for-learning-chinese/) | Lazy Chinese, BlaBla Chinese, Mandarin Corner |
| [italki: Chinese cartoons for kids](https://www.italki.com/en/blog/chinese-cartoons-for-kids) | 小猪佩奇 |
| [FluentU: Chinese cartoon TV shows](https://www.fluentu.com/blog/chinese/learn-chinese-cartoons/) | 喜羊羊与灰太狼 |

**Daily tips:** each tip is a one-sentence summary, in our words, of one study: Roediger & Karpicke 2006; Cepeda et al. 2006; Kornell, Hays & Bjork 2009; MacLeod et al. 2010; Seyll & Content 2021; Dumay & Gaskell 2007; Ludke, Ferreira & Overy 2014; Mitterer & McQueen 2009; Gollwitzer 1999; Lally et al. 2010; Hu & Nation 2000; Atkinson & Raugh 1975; Bjork & Bjork 2011. Links are in `src/content/tips.ts`; Atkinson & Raugh has none, since no copy could be checked.

## Software
Bundled into the app: [ts-fsrs](https://github.com/open-spaced-repetition/ts-fsrs) (MIT) for scheduling and [idb](https://github.com/jakearchibald/idb) (ISC) for storage.
