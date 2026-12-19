/**
 * Language detection for the coach page.
 *
 * The page answers in the language the visitor typed in: script, diacritics
 * and common words decide the language, mirroring the coach API's own
 * detector so the page and the server agree. Nothing is sent anywhere to
 * detect it.
 */

const SCRIPT_PATTERNS: Array<[string, RegExp]> = [
  ['arabic', /[\u0600-\u06FF\u0750-\u077F]/],
  ['hebrew', /[\u0590-\u05FF]/],
  ['cyrillic', /[\u0400-\u04FF]/],
  ['devanagari', /[\u0900-\u097F]/],
  ['thai', /[\u0E00-\u0E7F]/],
  ['hangul', /[\uAC00-\uD7AF\u1100-\u11FF]/],
  ['kana', /[\u3040-\u30FF]/],
  ['cjk', /[\u4E00-\u9FFF]/],
];

// Persian keheh, farsi yeh, heh with yeh, heh goal and پ چ ژ گ. A Persian
// keyboard types these where an Arabic one types ك and ي.
const PERSIAN_LETTERS = /[\u067E\u0686\u0698\u06AF\u06A9\u06CC\u06C0\u06D5]/; // پ چ ژ گ ک ی ۀ هٔ
const PERSIAN_WORDS = [
  'چیست', 'چگونه', 'بهترین', 'برای', 'بازی', 'تنظیمات', 'چطور',
  'کدام', 'آیا', 'باید', 'کنم', 'دهید', 'است', 'راهنما', 'میخوام', 'می‌خوام', 'آموزش',
  'تاکتیک', 'تكنيك', 'كنيك', 'كتيك', 'تکنیک', 'تاکنیک', 'پارسا', 'بارسا', 'نقشه', 'متا', 'معرفی', 'تحلیل', 'یاد بگیر',
  'بگو', 'میخواهم', 'می‌خواهم', 'مربی', 'نشانه‌گیری', 'بازیکن',
];
const UKRAINIAN_LETTERS = /[\u0404\u0407\u0490\u0454\u0457\u0491]/;

const LATIN_HINTS: Record<string, string[]> = {
  en: ['the', 'how', 'what', 'best', 'for', 'settings', 'game', 'guide', 'build', 'tips', 'walkthrough', 'boss', 'learn', 'teach'],
  es: ['cómo', 'como', 'mejor', 'para', 'configuración', 'juego', 'cuál', 'que', 'los', 'guía', 'consejos', 'aprender', 'enséñame'],
  fr: ['comment', 'meilleur', 'pour', 'jeu', 'paramètres', 'quel', 'les', 'est', 'guide', 'conseils', 'réglages', 'apprendre'],
  de: ['wie', 'beste', 'für', 'spiel', 'einstellungen', 'welche', 'und', 'ist', 'leitfaden', 'tipps', 'anleitung', 'lernen'],
  pt: ['como', 'melhor', 'para', 'jogo', 'configurações', 'qual', 'não', 'guia', 'dicas', 'ajustes', 'aprender'],
  it: ['come', 'migliore', 'per', 'gioco', 'impostazioni', 'quale', 'guida', 'consigli', 'passaggi', 'imparare'],
  tr: ['nasıl', 'iyi', 'için', 'oyun', 'ayarlar', 'hangi', 'rehber', 'ipuçları', 'adım', 'öğren'],
  id: ['cara', 'terbaik', 'untuk', 'game', 'pengaturan', 'panduan', 'tips', 'langkah', 'belajar'],
  nl: ['hoe', 'beste', 'voor', 'spel', 'instellingen', 'welke', 'gids', 'tips', 'stappen', 'leren'],
  pl: ['jak', 'najlepszy', 'dla', 'gra', 'ustawienia', 'który', 'poradnik', 'wskazówki', 'kroki', 'naucz'],
  vi: ['cách', 'tốt', 'nhất', 'cho', 'trò', 'chơi', 'cài', 'đặt', 'hướng', 'dẫn', 'học'],
};

const LATIN_DIACRITICS: Record<string, string> = {
  tr: 'çğıöşü',
  es: 'ñáéíóú¿¡',
  de: 'ßäöü',
  fr: 'àâçéèêëîïôùûüÿœ',
  pt: 'ãõáâçéêíóôú',
  it: 'àèéìòù',
  pl: 'ąćęłńóśźż',
  vi: 'ăâđêôơư',
  nl: 'ëïé',
};

export const RTL_LANGUAGES = new Set(['fa', 'ar', 'he', 'ur', 'ps', 'sd', 'yi', 'ku', 'ckb', 'dv', 'ug']);

const NATIVE_NAMES: Record<string, string> = {
  en: 'English', fa: 'فارسی', ar: 'العربية', he: 'עברית', tr: 'Türkçe', es: 'Español',
  fr: 'Français', de: 'Deutsch', ru: 'Русский', uk: 'Українська', pt: 'Português',
  it: 'Italiano', nl: 'Nederlands', pl: 'Polski', id: 'Bahasa Indonesia', vi: 'Tiếng Việt',
  th: 'ไทย', hi: 'हिन्दी', ja: '日本語', ko: '한국어', zh: '中文', sv: 'Svenska',
  no: 'Norsk', da: 'Dansk', fi: 'Suomi', cs: 'Čeština', el: 'Ελληνικά', ro: 'Română',
  hu: 'Magyar', bg: 'Български', sr: 'Српски', hr: 'Hrvatski', sk: 'Slovenčina',
  bn: 'বাংলা', ur: 'اردو', ms: 'Bahasa Melayu', fil: 'Filipino', ca: 'Català',
};

export function normalizeLanguage(raw: string | null | undefined): string {
  const clean = String(raw ?? '').trim().toLowerCase().replace('_', '-');
  if (!clean) return 'en';
  const base = clean.split('-')[0];
  return base || 'en';
}

export function deviceLanguage(): string {
  if (typeof navigator === 'undefined') return 'en';
  const list = Array.isArray(navigator.languages) && navigator.languages.length
    ? navigator.languages
    : [navigator.language];
  return normalizeLanguage(list[0]);
}

export function languageName(code: string): string {
  const base = normalizeLanguage(code);
  return NATIVE_NAMES[base] || base.toUpperCase();
}

export function isRtlLanguage(code: string): boolean {
  return RTL_LANGUAGES.has(normalizeLanguage(code));
}

/** The visitor's language, read from the words they typed; null when unsure. */
export function detectLanguageStrict(text: string): string | null {
  const raw = String(text ?? '').trim();
  if (!raw) return null;

  for (const [script, pattern] of SCRIPT_PATTERNS) {
    if (!pattern.test(raw)) continue;
    if (script === 'arabic') {
      if (PERSIAN_LETTERS.test(raw)) return 'fa';
      const lower = raw.toLowerCase();
      if (PERSIAN_WORDS.some((word) => lower.includes(word))) return 'fa';
      return 'ar';
    }
    if (script === 'hebrew') return 'he';
    if (script === 'cyrillic') return UKRAINIAN_LETTERS.test(raw) ? 'uk' : 'ru';
    if (script === 'devanagari') return 'hi';
    if (script === 'thai') return 'th';
    if (script === 'hangul') return 'ko';
    if (script === 'kana') return 'ja';
    if (script === 'cjk') return 'zh';
  }

  const lower = ` ${raw.toLowerCase().replace(/[^\p{L}\p{N}\s'’-]/gu, ' ').replace(/\s+/g, ' ')} `;
  const scores: Record<string, number> = {};
  for (const [lang, words] of Object.entries(LATIN_HINTS)) {
    scores[lang] = words.reduce((sum, word) => (lower.includes(` ${word} `) ? sum + 1 : sum), 0);
  }
  for (const [lang, chars] of Object.entries(LATIN_DIACRITICS)) {
    if ([...chars].some((ch) => lower.includes(ch))) {
      scores[lang] = (scores[lang] || 0) + 2;
    }
  }

  let best: string | null = null;
  let bestScore = 0;
  for (const [lang, score] of Object.entries(scores)) {
    if (score > bestScore) {
      best = lang;
      bestScore = score;
    }
  }
  return bestScore >= 1 ? best : null;
}

/** The visitor's language, falling back to the device language. */
export function detectLanguage(text: string): string {
  return detectLanguageStrict(text) || deviceLanguage();
}
