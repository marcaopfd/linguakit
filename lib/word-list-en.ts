/**
 * Five-letter English words for the daily puzzle, in three bands.
 *
 * Same shape as the Portuguese list and the same reason for existing: the
 * course vocabulary held fifty-eight of them, which runs out in two months.
 *
 * easy    — met in the first levels: food, colours, home, school, weather.
 * medium  — everyday but past the basics.
 * hard    — abstract or uncommon, the kind that needs the letters to be worked
 *           out rather than recalled.
 */

/*
 * ─── SEIS PALAVRAS SAÍRAM DAQUI, E NÃO É CAPRICHO ─────────────────────────
 *
 * Esta lista nasceu sem uso: a Palavra do Dia era portuguesa para todo mundo,
 * então ninguém nunca digitou uma resposta inglesa. A partir de agora digita —
 * e aí a grafia das respostas passou a importar pela primeira vez.
 *
 * O curso é britânico, e isso é teste, não preferência (ver
 * tests/ingles-britanico.test.ts): a resposta digitada é comparada letra a
 * letra, e o aluno que aprende "colour" na unidade não pode ser obrigado a
 * acertar "color" no jogo da mesma tela. Como a forma britânica tem seis
 * letras, não havia como trocar: só havia como tirar.
 *
 *   color → colour      honor → honour      ardor → ardour
 *   arbor → arbour      furor → furore      truck → lorry
 *
 * Continuam valendo como TENTATIVA, porque o dicionário de chutes
 * (lib/word-dictionary-en.ts) vem do Webster's americano: quem digitar
 * "color" não ouve que não é palavra, só não vai encontrar isso como resposta.
 */

export const EN_EASY = [
  'hello', 'water', 'bread', 'green', 'black', 'white', 'small', 'heavy',
  'cheap', 'juice', 'happy', 'house', 'table', 'chair', 'night', 'light',
  'money', 'phone', 'train', 'apple', 'beach', 'child', 'class', 'clean',
  'close', 'cloud', 'dance', 'drink', 'drive', 'early', 'earth', 'eight',
  'enjoy', 'every', 'field', 'first', 'floor', 'fruit', 'glass', 'grass',
  'great', 'group', 'heart', 'horse', 'hotel', 'hours', 'large', 'learn',
  'leave', 'lemon', 'lunch', 'metal', 'month', 'mouth', 'music', 'never',
  'north', 'often', 'party', 'paper', 'place', 'plant', 'plate', 'price',
  'quick', 'radio', 'right', 'river', 'roads', 'salad', 'sheep', 'shirt',
  'shoes', 'short', 'sleep', 'smile', 'snack', 'sound', 'south', 'speak',
  'sport', 'start', 'store', 'story', 'study', 'sugar', 'sweet', 'teach',
  'thank', 'think', 'three', 'today', 'tired', 'towel', 'tower', 
  'uncle', 'under', 'visit', 'voice', 'watch', 'where', 'which', 'woman',
  'world', 'write', 'young', 'about', 'after', 'again', 'below', 'books', 'bring', 'build', 'catch', 'clock', 'count', 'dream',
  'dress', 'fresh', 'front', 'funny', 'laugh', 'match', 'maybe',
  'movie', 'offer', 'order', 'other', 'pizza', 'plane', 'point',
  'ready', 'round', 'shall', 'share', 'shine', 'sorry', 'spend', 'stand',
  'still', 'sunny', 'their', 'there', 'those', 'tooth', ] as const

export const EN_MEDIUM = [
  'above', 'actor', 'adapt', 'adult', 'agent', 'agree', 'ahead', 'alarm',
  'album', 'alert', 'alike', 'alive', 'allow', 'alone', 'along', 'among',
  'anger', 'angle', 'angry', 'apart', 'apply', 'argue', 'arise', 'armed',
  'array', 'arrow', 'aside', 'asset', 'audio', 'avoid', 'award', 'aware',
  'basic', 'basis', 'began', 'begin', 'being', 'bench', 'birth', 'blame',
  'blank', 'blind', 'block', 'blood', 'board', 'boost', 'bound', 'brain',
  'brand', 'brave', 'break', 'breed', 'brief', 'broad', 'broke', 'brown',
  'built', 'buyer', 'check', 'chest', 'chief', 'chose', 'civil', 'claim',
  'clear', 'click', 'climb', 'coach', 'coast', 'could', 'court', 'cover',
  'craft', 'crash', 'cream', 'crime', 'cross', 'crowd', 'crown', 'curve',
  'cycle', 'daily', 'dated', 'dealt', 'death', 'debut', 'delay', 'depth',
  'doing', 'doubt', 'dozen', 'draft', 'drama', 'drawn', 'drill', 'drove',
  'eager', 'elite', 'empty', 'enemy', 'enter', 'entry', 'equal', 'error',
  'event', 'exact', 'exist', 'extra', 'faith', 'false', 'fault', 'fifth',
  'fifty', 'fight', 'final', 'fixed', 'flash', 'fleet', 'fluid', 'focus',
  'force', 'forth', 'forty', 'forum', 'found', 'frame', 'frank', 'fraud',
  'given', 'grace', 'grade', 'grant', 'guard', 'guess', 'guest', 'guide',
  'human', 'ideal', 'image', 'index', 'inner', 'input', 'issue',
] as const

export const EN_HARD = [
  'abide', 'abyss', 'acrid', 'adept', 'adorn', 'affix', 'agile', 'aloof',
  'amble', 'amend', 'amiss', 'ample', 'angst', 'aptly', 
  'atlas', 'augur', 'avail', 'avert', 'awash', 'azure', 'banal', 'baste',
  'bawdy', 'beget', 'befit', 'belie', 'berth', 'bevel', 'bland', 'bleak',
  'blend', 'bloat', 'blunt', 'bluff', 'bogus', 'brash', 'brisk', 'broth',
  'cache', 'caper', 'carat', 'caste', 'cater', 'caulk', 'cease', 'chafe',
  'chasm', 'chide', 'churl', 'cinch', 'clamp', 'clash', 'cleft', 'cling',
  'clout', 'conch', 'covet', 'cower', 'credo', 'crept', 'crone', 'crude',
  'crypt', 'cubic', 'curio', 'curse', 'cynic', 'daunt', 'debit', 'decay',
  'decoy', 'decry', 'defer', 'deign', 'deity', 'delve', 'demur', 'denim',
  'deter', 'dicey', 'dingy', 'dirge', 'ditty', 'dogma', 'douse', 'dowdy',
  'dowry', 'dread', 'drone', 'dross', 'druid', 'eclat', 'edict', 'eerie',
  'egret', 'eject', 'elate', 'elder', 'elfin', 'elope', 'elude', 'embed',
  'emcee', 'emend', 'emote', 'endow', 'ennui', 'ensue', 'envoy', 'epoch',
  'equip', 'erode', 'ether', 'ethos', 'evade', 'evoke', 'exalt', 'excel',
  'exert', 'exile', 'expel', 'extol', 'exult', 'fable', 'facet', 'feign',
  'feint', 'fetid', 'fiery', 'flair', 'fleck', 'flout', 'foray', 'forge',
  'forte', 'foyer', 'frail', 'frown', 'gaffe', 'gamut', 'gauge',
  'gaunt', 'genre', 'girth', 'glean', 'glide', 'gloat', 'gnarl', 'gorge',
  'grasp', 'grate', 'gravy', 'grimy', 'groom', 'grope', 'gruel', 'guile',
] as const
