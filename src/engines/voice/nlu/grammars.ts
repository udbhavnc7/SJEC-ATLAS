import type { VoiceLanguageCode } from '../languageRegistry';
import type { NluIntent } from './types';

export type CommandIntent = Extract<
  NluIntent,
  'repeat' | 'next' | 'back' | 'slower' | 'faster' | 'stop' | 'where_am_i' | 'lost' | 'help' | 'confirm_yes' | 'confirm_no'
>;

export interface LanguageGrammar {
  /** Language whose command vocabulary is used. Tulu/Konkani use proxy grammars. */
  code: VoiceLanguageCode;
  originCues: string[];
  originSuffixes: string[];
  destinationCues: string[];
  destinationSuffixes: string[];
  connectors: string[];
  setOriginCues: string[];
  setDestinationCues: string[];
  nearestCues: string[];
  placeInfoCues: string[];
  commands: Record<CommandIntent, string[]>;
  languageCues: string[];
  languageNames: Array<{ code: VoiceLanguageCode; phrases: string[] }>;
}

const english: LanguageGrammar = {
  code: 'en',
  originCues: [
    'i am at', 'i m at', 'im at', 'i am in', 'i m in', 'im in',
    'starting at', 'start at', 'starting from', 'start from', 'from',
    'my location is', 'i am near', 'i m near', 'at',
  ],
  originSuffixes: [],
  destinationCues: [
    'take me to', 'navigate to', 'directions to', 'how do i get to',
    'how do i go to', 'how to get to', 'i want to go to', 'i need to go to',
    'i want to go', 'lead me to', 'guide me to', 'route to', 'walk to', 'go to', 'to',
  ],
  destinationSuffixes: [],
  connectors: ['and then', 'and', 'then', 'also'],
  setOriginCues: ['set origin to', 'set my origin to', 'set starting point to', 'my starting point is'],
  setDestinationCues: ['set destination to', 'set my destination to', 'destination is', 'destination'],
  nearestCues: [
    'where is the nearest', 'where is the closest', 'find the nearest', 'find nearest',
    'i need the nearest', 'nearest', 'closest',
  ],
  placeInfoCues: [
    'where is', 'where are', 'what is', 'tell me about', 'info about',
    'information about', 'show me', 'find',
  ],
  commands: {
    repeat: ['repeat that', 'say that again', 'say again', 'can you repeat', 'could you repeat', 'repeat', 'again', 'replay'],
    next: ['next step', 'next', 'continue', 'go on', 'move on', 'forward'],
    back: ['go back', 'previous step', 'last step', 'step back', 'back', 'previous'],
    slower: ['slow down', 'speak slower', 'speak slowly', 'slower'],
    faster: ['speed up', 'speak faster', 'faster', 'hurry'],
    stop: ['stop navigation', 'stop', 'cancel', 'end navigation', 'end', 'quit', 'exit'],
    where_am_i: ['where am i', 'what is my location', 'my location', 'locate me', 'current location'],
    lost: ['i am lost', 'i m lost', 'im lost', 'i lost my way', 'lost'],
    help: ['what can you do', 'voice commands', 'commands', 'help', 'how does this work'],
    confirm_yes: ['start navigation', 'yes', 'yeah', 'yep', 'ok', 'okay', 'sure', 'start', 'go ahead', 'confirm', 'correct', 'that is right'],
    confirm_no: ['not that', 'cancel that', 'no thanks', 'nope', 'no', 'wrong', 'negative'],
  },
  languageCues: ['speak in', 'switch to', 'change language to', 'use', 'in'],
  languageNames: [
    { code: 'en', phrases: ['english'] },
    { code: 'hi', phrases: ['hindi'] },
    { code: 'kn', phrases: ['kannada'] },
    { code: 'ml', phrases: ['malayalam'] },
    { code: 'tcy', phrases: ['tulu'] },
    { code: 'kok', phrases: ['konkani'] },
  ],
};

const hindi: LanguageGrammar = {
  code: 'hi',
  originCues: [
    'मैं यहाँ से', 'मैं यहां से', 'यहाँ से', 'यहां से', 'यहाँ', 'यहां',
    'main yahan se', 'mein yahan se', 'yahan se', 'yahaan se',
  ],
  originSuffixes: [
    'के पास हूँ', 'के पास हूं', 'के पास हू', 'पर हूँ', 'पर हूं', 'पर हू',
    'में हूँ', 'में हूं', 'में हू', 'से', 'se',
    'ke paas hoon', 'ke paas hun', 'par hoon', 'par hun', 'mein hoon', 'mein hun',
  ],
  destinationCues: [
    'ले चलो', 'ले चलिए', 'ले चलिये', 'कैसे जाऊँ', 'कैसे जाऊं', 'कैसे पहुँचूँ',
    'रास्ता बताओ', 'रास्ता बताइए', 'पहुँचाओ', 'पहुंचाओ', 'पहुँचाइए',
    'जाना है', 'जाना चाहता हूँ', 'जाना चाहती हूँ',
    'le chalo', 'le chaliye', 'kaise jaun', 'kaise pahunchu', 'rasta batao',
    'raasta batao', 'pahunchao', 'jana hai', 'jaana hai', 'jana chahta hoon',
  ],
  destinationSuffixes: [
    'जाना चाहता हूँ', 'जाना चाहती हूँ', 'जाना है', 'रास्ता बताओ', 'रास्ता बताइए',
    'ले चलो', 'ले चलिए', 'ले चलिये', 'कैसे जाऊँ', 'कैसे जाऊं', 'पहुँचाओ', 'पहुंचाओ',
    'तक', 'jana chahta hoon', 'jana hai', 'jaana hai', 'rasta batao', 'raasta batao',
    'le chalo', 'le chaliye', 'kaise jaun', 'pahunchao', 'tak',
  ],
  connectors: ['और फिर', 'और', 'फिर', 'तथा', 'and', 'then', 'aur', 'phir'],
  setOriginCues: ['शुरुआत', 'प्रारंभ', 'आरंभ', 'यहाँ से शुरू', 'starting point', 'origin'],
  setDestinationCues: ['मंज़िल', 'मंजिल', 'गंतव्य', 'destination'],
  nearestCues: [
    'सबसे नज़दीकी', 'सबसे नजदीकी', 'नज़दीकी', 'नजदीकी', 'पास का', 'पास की', 'पास',
    'sabse nazdeeki', 'sabse najdiki', 'nazdeeki', 'najdiki', 'paas ka', 'paas ki',
  ],
  placeInfoCues: [
    'कहाँ है', 'कहां है', 'कहाँ हैं', 'कहां हैं', 'क्या है', 'के बारे में', 'जानकारी',
    'दिखाओ', 'दिखाइए', 'ढूंढो', 'ढूँढो',
    'kahan hai', 'kaha hai', 'kya hai', 'ke baare mein', 'jankari', 'dikhao', 'dhundo',
  ],
  commands: {
    repeat: ['फिर से बोलो', 'फिर से', 'दोबारा', 'दोहराओ', 'पुनः', 'phir se bolo', 'phir se', 'dobara', 'dohrao', 'punah'],
    next: ['अगला कदम', 'अगला', 'आगे', 'जारी रखो', 'agla kadam', 'agla', 'aage', 'jaari rakho'],
    back: ['पिछला कदम', 'पिछला', 'पीछे', 'वापस', 'pichla kadam', 'pichla', 'peeche', 'wapas'],
    slower: ['धीरे बोलो', 'धीरे', 'धीमा', 'dheere bolo', 'dheere', 'dheema'],
    faster: ['तेज़ बोलो', 'तेज बोलो', 'तेज़', 'तेज', 'जल्दी', 'tez bolo', 'tez', 'jaldi'],
    stop: ['बंद करो', 'बंद', 'रुको', 'रोको', 'रद्द करो', 'रद्द', 'band karo', 'band', 'ruko', 'radd'],
    where_am_i: ['मैं कहाँ हूँ', 'मैं कहां हूं', 'मेरी जगह', 'मेरी लोकेशन', 'main kahan hoon', 'meri jagah', 'meri location'],
    lost: ['मैं खो गया', 'मैं खो गई', 'रास्ता भूल गया', 'main kho gaya', 'main kho gayi', 'rasta bhool gaya'],
    help: ['क्या कर सकते हो', 'मदद', 'सहायता', 'madad', 'sahayata'],
    confirm_yes: ['ठीक है', 'शुरू करो', 'हाँ', 'हां', 'ठीक', 'सही', 'चलो', 'theek hai', 'shuru karo', 'haan', 'ha', 'theek', 'sahi', 'chalo'],
    confirm_no: ['नहीं चाहिए', 'नहीं', 'ना', 'गलत', 'रद्द', 'nahin chahiye', 'nahin', 'na', 'galat'],
  },
  languageCues: ['में बोलो', 'में बोलिए', 'भाषा बदलो', 'भाषा बदलिए', 'mein bolo', 'mein boliye', 'bhasha badlo'],
  languageNames: [
    { code: 'en', phrases: ['अंग्रेज़ी', 'अंग्रेजी', 'इंग्लिश', 'angrezi', 'english'] },
    { code: 'hi', phrases: ['हिंदी', 'हिन्दी', 'hindi'] },
    { code: 'kn', phrases: ['कन्नड़', 'कन्नड', 'kannada'] },
    { code: 'ml', phrases: ['मलयालम', 'malayalam'] },
    { code: 'tcy', phrases: ['तुलु', 'tulu'] },
    { code: 'kok', phrases: ['कोंकणी', 'konkani'] },
  ],
};

const kannada: LanguageGrammar = {
  code: 'kn',
  originCues: [
    'ನಾನು ಇಲ್ಲಿ', 'ನಾನು ಇಲ್ಲಿಂದ', 'ಇಲ್ಲಿಂದ', 'nanu illi', 'nanu illinda', 'illinda',
  ],
  originSuffixes: [
    'ನಲ್ಲಿ ಇದ್ದೇನೆ', 'ನಲ್ಲಿ ಇದ್ದೀನಿ', 'ಬಳಿ ಇದ್ದೇನೆ', 'ಬಳಿ ಇದ್ದೀನಿ',
    'ಹತ್ತಿರ ಇದ್ದೇನೆ', 'ಹತ್ತಿರ ಇದ್ದೀನಿ', 'ಸಮೀಪ ಇದ್ದೇನೆ',
    'ನಿಂದ', 'ದಿಂದ', 'ಇಂದ', 'nalli iddeni', 'nalli iddeeni', 'bali iddeni', 'bali iddeeni',
    'hattira iddeni', 'hattira iddeeni', 'sameepa iddeni',
    'ninda', 'dinda', 'inda',
  ],
  destinationCues: [
    'ಕರೆದುಕೊಂಡು ಹೋಗಿ', 'ಕರೆದುಕೊಂಡು ಹೋಗು', 'ದಾರಿ ತೋರಿಸಿ', 'ದಾರಿ ಹೇಳಿ', 'ತಲುಪಿಸಿ',
    'ಹೋಗಬೇಕು', 'ಹೋಗಬೇಕಿದೆ', 'karedukondu hogi', 'dari torisi', 'dari heli', 'talupisi', 'hogabeku',
  ],
  destinationSuffixes: [
    'ಕರೆದುಕೊಂಡು ಹೋಗಿ', 'ಕರೆದುಕೊಂಡು ಹೋಗು', 'ದಾರಿ ತೋರಿಸಿ', 'ದಾರಿ ಹೇಳಿ', 'ತಲುಪಿಸಿ',
    'ವರೆಗೆ', 'ಗೂ', 'ಿಗೆ', 'ಗೆ', 'ಹೋಗಬೇಕು', 'ಹೋಗಬೇಕಿದೆ',
    'karedukondu hogi', 'dari torisi', 'dari heli', 'talupisi',
    'varege', 'goo', 'ige', 'ge', 'hogabeku',
  ],
  connectors: ['ಮತ್ತು ನಂತರ', 'ಮತ್ತು', 'ನಂತರ', 'ಆಮೇಲೆ', 'matthu nantara', 'matthu', 'nantara', 'aamele'],
  setOriginCues: ['ಆರಂಭ', 'ಪ್ರಾರಂಭ', 'starting point', 'origin'],
  setDestinationCues: ['ಗಮ್ಯಸ್ಥಾನ', 'destination'],
  nearestCues: ['ಹತ್ತಿರದ', 'ಹತ್ತಿರ', 'ಸಮೀಪದ', 'hattira', 'hattira', 'sameepada'],
  placeInfoCues: [
    'ಎಲ್ಲಿ ಇದೆ', 'ಎಲ್ಲಿದೆ', 'ಏನು', 'ಬಗ್ಗೆ', 'ಮಾಹಿತಿ', 'ತೋರಿಸಿ', 'ಹುಡುಕಿ',
    'elli ide', 'ellide', 'enu', 'bagge', 'mahiti', 'torisi', 'huduki',
  ],
  commands: {
    repeat: ['ಮತ್ತೆ ಹೇಳಿ', 'ಮತ್ತೊಮ್ಮೆ', 'ಮತ್ತೆ', 'ಪುನಃ', 'matte heli', 'matte', 'punah'],
    next: ['ಮುಂದಿನ ಹೆಜ್ಜೆ', 'ಮುಂದಿನ', 'ಮುಂದೆ', 'ಮುಂದುವರಿಸಿ', 'mundina hejje', 'mundina', 'munde', 'munduvarisi'],
    back: ['ಹಿಂದಿನ ಹೆಜ್ಜೆ', 'ಹಿಂದಿನ', 'ಹಿಂದೆ', 'ಹಿಂದಕ್ಕೆ', 'hindina hejje', 'hindina', 'hinde', 'hindakke'],
    slower: ['ನಿಧಾನವಾಗಿ ಹೇಳಿ', 'ನಿಧಾನವಾಗಿ', 'ನಿಧಾನ', 'nidhanavagi heli', 'nidhanavagi', 'nidhana'],
    faster: ['ವೇಗವಾಗಿ ಹೇಳಿ', 'ವೇಗವಾಗಿ', 'ವೇಗ', 'ಬೇಗ', 'vegavagi heli', 'vegavagi', 'vega', 'bega'],
    stop: ['ನಿಲ್ಲಿಸಿ', 'ನಿಲ್ಲು', 'ಬಂದ್ ಮಾಡಿ', 'ಬಂದ್', 'ರದ್ದು', 'nillisi', 'nillu', 'band madi', 'band', 'raddu'],
    where_am_i: ['ನಾನು ಎಲ್ಲಿದ್ದೇನೆ', 'ನನ್ನ ಸ್ಥಳ', 'ನನ್ನ ಲೊಕೇಶನ್', 'nanu elliddeni', 'nanna sthala', 'nanna location'],
    lost: ['ನಾನು ದಾರಿ ತಪ್ಪಿದ್ದೇನೆ', 'ದಾರಿ ತಪ್ಪಿದೆ', 'nanu dari tappiddeni', 'dari tappide'],
    help: ['ಸಹಾಯ ಮಾಡಿ', 'ಸಹಾಯ', 'sahaya madi', 'sahaya'],
    confirm_yes: ['ಪ್ರಾರಂಭಿಸಿ', 'ಶುರು ಮಾಡಿ', 'ಹೌದು', 'ಸರಿ', 'ಓಕೆ', 'prarambhisi', 'shuru madi', 'haudu', 'sari'],
    confirm_no: ['ಬೇಡ', 'ಇಲ್ಲ', 'ತಪ್ಪು', 'ರದ್ದು', 'beda', 'illa', 'tappu', 'raddu'],
  },
  languageCues: ['ನಲ್ಲಿ ಮಾತನಾಡಿ', 'ಗೆ ಬದಲಿಸಿ', 'ಭಾಷೆ ಬದಲಿಸಿ', 'nalli matanadi', 'bhasha badalisi'],
  languageNames: [
    { code: 'en', phrases: ['ಇಂಗ್ಲಿಷ್', 'ಆಂಗ್ಲ', 'english', 'inglish'] },
    { code: 'hi', phrases: ['ಹಿಂದಿ', 'hindi'] },
    { code: 'kn', phrases: ['ಕನ್ನಡ', 'kannada'] },
    { code: 'ml', phrases: ['ಮಲಯಾಳಂ', 'malayalam'] },
    { code: 'tcy', phrases: ['ತುಳು', 'tulu'] },
    { code: 'kok', phrases: ['ಕೊಂಕಣಿ', 'konkani'] },
  ],
};

const malayalam: LanguageGrammar = {
  code: 'ml',
  originCues: [
    'ഞാൻ ഇവിടെ', 'ഞാൻ ഇവിടെ നിന്ന്', 'ഇവിടെ നിന്ന്', 'njan ivide', 'njan ivide ninnu', 'ivide ninnu',
  ],
  originSuffixes: [
    'ഇൽ ഉണ്ട്', 'ഇലുണ്ട്', 'ഇൽ ഉണ്ടു', 'നിൽ ഉണ്ട്', 'നിലുണ്ട്',
    'സമീപം ഉണ്ട്', 'അടുത്ത് ഉണ്ട്', 'ഇന് സമീപം ഉണ്ട്',
    'നിന്ന്', 'ിൽ', 'ഇൽ', 'il undu', 'ilundu', 'nil undu', 'sameepam undu', 'aduthu undu', 'ninnu', 'il',
  ],
  destinationCues: [
    'കൊണ്ടുപോകൂ', 'കൊണ്ടുപോകുക', 'വഴി പറയൂ', 'വഴി പറയുക', 'എത്തിക്കൂ', 'എത്തിക്കുക',
    'പോകണം', 'എത്തണം', 'kondhu pokoo', 'vazhi parayoo', 'ethikkoo', 'poganam', 'ethanam',
  ],
  destinationSuffixes: [
    'കൊണ്ടുപോകൂ', 'കൊണ്ടുപോകുക', 'വഴി പറയൂ', 'വഴി പറയുക', 'എത്തിക്കൂ', 'എത്തിക്കുക',
    'ിലേക്ക്', 'ഇലേക്ക്', 'ലേക്ക്', 'ലേക്കു', 'വരെ', 'പോകണം', 'എത്തണം',
    'lekk', 'ilekk', 'vare', 'poganam', 'ethanam',
  ],
  connectors: ['ഒപ്പം', 'പിന്നെ', 'കൂടാതെ', 'oppam', 'pinne', 'koodathe'],
  setOriginCues: ['തുടക്കം', 'ആരംഭം', 'starting point', 'origin'],
  setDestinationCues: ['ലക്ഷ്യസ്ഥാനം', 'destination'],
  nearestCues: ['ഏറ്റവും അടുത്ത', 'അടുത്തുള്ള', 'സമീപത്തുള്ള', 'ettavum adutha', 'aduthulla', 'sameepathulla'],
  placeInfoCues: [
    'എവിടെയാണ്', 'എവിടെ', 'എന്താണ്', 'വിവരം', 'കാണിച്ചു തരൂ', 'തിരയൂ', 'പറയൂ', 'കുറിച്ച്',
    'evideyanu', 'evide', 'enthu', 'vivaram', 'kanichu tharu', 'thirayoo', 'parayoo', 'kurichu',
  ],
  commands: {
    repeat: ['വീണ്ടും പറയൂ', 'വീണ്ടും', 'ആവർത്തിക്കൂ', 'veendum parayoo', 'veendum', 'aavarthikkoo'],
    next: ['അടുത്ത ഘട്ടം', 'അടുത്തത്', 'മുന്നോട്ട്', 'തുടരൂ', 'adutha ghattam', 'aduthatu', 'munnottu', 'thudaroo'],
    back: ['മുൻപത്തെ', 'പിന്നോട്ട്', 'തിരികെ', 'munpathe', 'pinnottu', 'thirike'],
    slower: ['പതുക്കെ പറയൂ', 'പതുക്കെ', 'patukke parayoo', 'patukke'],
    faster: ['വേഗം പറയൂ', 'വേഗത്തിൽ', 'വേഗം', 'vegam parayoo', 'vegathil', 'vegam'],
    stop: ['നിർത്തുക', 'നിർത്തൂ', 'റദ്ദാക്കുക', 'nirthuka', 'nirthoo', 'raddakuka'],
    where_am_i: ['ഞാൻ എവിടെയാണ്', 'എന്റെ സ്ഥലം', 'എന്റെ ലൊക്കേഷൻ', 'njan evideyanu', 'ente sthalam', 'ente location'],
    lost: ['ഞാൻ വഴി തെറ്റി', 'വഴി തെറ്റിപ്പോയി', 'njan vazhi thetti', 'vazhi thettippoyi'],
    help: ['സഹായിക്കൂ', 'സഹായം', 'sahayikkoo', 'sahayam'],
    confirm_yes: ['തുടങ്ങൂ', 'ആരംഭിക്കൂ', 'അതെ', 'ശരി', 'ഓക്കേ', 'thudangoo', 'aarambhikoo', 'athe', 'sheri'],
    confirm_no: ['വേണ്ട', 'അല്ല', 'ഇല്ല', 'തെറ്റ്', 'venda', 'alla', 'illa', 'thettu'],
  },
  languageCues: ['സംസാരിക്കൂ', 'ആക്കൂ', 'ഭാഷ മാറ്റൂ', 'samsarikk', 'bhasha maattu'],
  languageNames: [
    { code: 'en', phrases: ['ഇംഗ്ലീഷ്', 'ആംഗലം', 'english', 'inglish'] },
    { code: 'hi', phrases: ['ഹിന്ദി', 'hindi'] },
    { code: 'kn', phrases: ['കന്നഡ', 'kannada'] },
    { code: 'ml', phrases: ['മലയാളം', 'malayalam'] },
    { code: 'tcy', phrases: ['തുളു', 'tulu'] },
    { code: 'kok', phrases: ['കൊങ്കണി', 'konkani'] },
  ],
};

export const LANGUAGE_GRAMMARS: Record<'en' | 'hi' | 'kn' | 'ml', LanguageGrammar> = {
  en: english,
  hi: hindi,
  kn: kannada,
  ml: malayalam,
};

/**
 * Tulu has no browser recogniser; command input is proxied through the Kannada
 * grammar/recogniser. Konkani is proxied through Hindi. No Tulu/Konkani command
 * words are invented here.
 */
export function grammarFor(language: VoiceLanguageCode): LanguageGrammar {
  if (language === 'tcy') return LANGUAGE_GRAMMARS.kn;
  if (language === 'kok') return LANGUAGE_GRAMMARS.hi;
  return LANGUAGE_GRAMMARS[language];
}

export function recognitionProxyLanguage(language: VoiceLanguageCode): VoiceLanguageCode {
  if (language === 'tcy') return 'kn';
  if (language === 'kok') return 'hi';
  return language;
}
