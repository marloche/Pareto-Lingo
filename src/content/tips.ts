// One learning-habit tip a day on Today, each from a study (checked 2026-12-07). A new tip each study
// day, in a fixed order that wraps around.

export interface Tip {
  text: string;
  /** "Authors, year": the study the tip comes from. */
  cite: string;
  /** Where to read it; left out where no link could be checked. */
  url?: string;
}

export const TIPS: Tip[] = [
  {
    text: 'Test yourself instead of rereading. Pulling an answer from memory makes it last longer than studying it again.',
    cite: 'Roediger & Karpicke, 2006',
    url: 'https://pubmed.ncbi.nlm.nih.gov/16507066/',
  },
  {
    text: 'A little every day beats one long session. Reviews spread over days are what make words stay.',
    cite: 'Cepeda et al., 2006',
    url: 'https://pubmed.ncbi.nlm.nih.gov/16719566/',
  },
  {
    text: 'Guess before you look. A wrong guess followed by the answer teaches more than reading the answer straight away.',
    cite: 'Kornell, Hays & Bjork, 2009',
    url: 'https://pubmed.ncbi.nlm.nih.gov/19586265/',
  },
  {
    text: 'Say new words out loud. Words read aloud are remembered better than words read silently.',
    cite: 'MacLeod et al., 2010',
    url: 'https://doi.org/10.1037/a0018785',
  },
  {
    text: 'Write new letters by hand. Learning new characters by handwriting led to better recognition than typing them, for children and adults.',
    cite: 'Seyll & Content, 2021',
    url: 'https://www.frontiersin.org/articles/10.3389/fpsyg.2021.726454/full',
  },
  {
    text: 'Sleep on it. Newly learned words only start behaving like real words after a night’s sleep.',
    cite: 'Dumay & Gaskell, 2007',
    url: 'https://eprints.whiterose.ac.uk/7437/',
  },
  {
    text: 'Sing along. Adults who learned foreign phrases by singing them remembered them better than those who spoke them.',
    cite: 'Ludke, Ferreira & Overy, 2014',
    url: 'https://pubmed.ncbi.nlm.nih.gov/23860945/',
  },
  {
    text: 'Watch with subtitles in the language you’re learning, not in English. Subtitles in your own language made viewers worse at the foreign speech.',
    cite: 'Mitterer & McQueen, 2009',
    url: 'https://doi.org/10.1371/journal.pone.0007785',
  },
  {
    text: 'Tie practice to something you already do: “after my morning coffee, I do my reviews.” If-then plans make goals much more likely to happen.',
    cite: 'Gollwitzer, 1999',
    url: 'https://doi.org/10.1037/0003-066X.54.7.493',
  },
  {
    text: 'Give it about two months. A new daily habit took 66 days on average to become automatic, and longer for harder ones.',
    cite: 'Lally et al., 2010',
    url: 'https://core.ac.uk/download/70653523.pdf',
  },
  {
    text: 'Why the most common words come first: reading comfortably takes knowing about 98% of the words on the page, and the most common words get you there fastest.',
    cite: 'Hu & Nation, 2000',
    url: 'https://scholarspace.manoa.hawaii.edu/items/dfe724c0-c66f-4afe-9164-d6c6a59585d4/full',
  },
  {
    text: 'Stuck on a word? Link its sound to an English word and picture the two together. This “keyword” trick raised recall of Russian words from 46% to 72%.',
    cite: 'Atkinson & Raugh, 1975',
  },
  {
    text: 'Hard is good. Recall that feels like a struggle is often what builds memory that lasts, so a “Hard” or “Forgot” is part of learning.',
    cite: 'Bjork & Bjork, 2011',
    url: 'https://bjorklab.psych.ucla.edu/wp-content/uploads/sites/13/2016/04/EBjork_RBjork_2011.pdf',
  },
];

/** Today's tip, from the study day ("2026-12-07"): the next one each day, starting over after the last. */
export function tipFor(day: string): Tip {
  const n = Math.floor(Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8, 10)) / 86_400_000);
  return TIPS[((n % TIPS.length) + TIPS.length) % TIPS.length];
}
