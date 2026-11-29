import type { RouteInstructionKey } from '@/types/atlas';
import type { RouteStep } from '@/types/navigation';

export type DirectionLanguage = 'en' | 'hi' | 'kn' | 'tcy' | 'kok' | 'ml';

export const DIRECTION_LANGUAGES: Array<{ code: DirectionLanguage; label: string }> = [
  { code: 'en', label: 'EN' },
  { code: 'kn', label: 'ಕನ್ನಡ' },
  { code: 'hi', label: 'हिन्दी' },
  { code: 'ml', label: 'മലയാളം' },
  { code: 'tcy', label: 'ತುಳು' },
  { code: 'kok', label: 'कोंकणी' },
];

type Template = (target: string) => string;
const movement: Record<DirectionLanguage, Record<string, Template>> = {
  en: {
    head: (to) => `Head toward ${to}`,
    left: (to) => `Turn left toward ${to}`,
    right: (to) => `Turn right toward ${to}`,
    around: (to) => `Turn around toward ${to}`,
    straight: (to) => `Continue straight toward ${to}`,
    continue: (to) => `Continue toward ${to}`,
    arrive: (to) => `Arrive at ${to}`,
  },
  hi: {
    head: (to) => `${to} की ओर बढ़ें`, left: (to) => `${to} की ओर बाएँ मुड़ें`, right: (to) => `${to} की ओर दाएँ मुड़ें`,
    around: (to) => `${to} की ओर मुड़कर वापस जाएँ`, straight: (to) => `${to} की ओर सीधे आगे बढ़ें`, continue: (to) => `${to} की ओर आगे बढ़ें`, arrive: (to) => `${to} पर पहुँचें`,
  },
  kn: {
    head: (to) => `${to} ಕಡೆಗೆ ಸಾಗಿರಿ`, left: (to) => `${to} ಕಡೆಗೆ ಎಡಕ್ಕೆ ತಿರುಗಿ`, right: (to) => `${to} ಕಡೆಗೆ ಬಲಕ್ಕೆ ತಿರುಗಿ`,
    around: (to) => `${to} ಕಡೆಗೆ ತಿರುಗಿ ಹಿಂತಿರುಗಿ`, straight: (to) => `${to} ಕಡೆಗೆ ನೇರವಾಗಿ ಮುಂದುವರಿಯಿರಿ`, continue: (to) => `${to} ಕಡೆಗೆ ಮುಂದುವರಿಯಿರಿ`, arrive: (to) => `${to} ತಲುಪಿರಿ`,
  },
  ml: {
    head: (to) => `${to} ലക്ഷ്യമാക്കി നീങ്ങുക`, left: (to) => `${to} ലക്ഷ്യമാക്കി ഇടത്തേക്ക് തിരിയുക`, right: (to) => `${to} ലക്ഷ്യമാക്കി വലത്തേക്ക് തിരിയുക`,
    around: (to) => `${to} ലക്ഷ്യമാക്കി തിരിഞ്ഞ് മടങ്ങുക`, straight: (to) => `${to} ലക്ഷ്യമാക്കി നേരെ മുന്നോട്ട് പോകുക`, continue: (to) => `${to} ലക്ഷ്യമാക്കി തുടരുക`, arrive: (to) => `${to} ൽ എത്തിച്ചേരുക`,
  },
  kok: {
    head: (to) => `${to} कडेन वचात`, left: (to) => `${to} कडेन दाव्याक वळात`, right: (to) => `${to} कडेन उजव्या वटेन वळात`,
    around: (to) => `${to} कडेन परत वळात`, straight: (to) => `${to} कडेन सरळ वचात`, continue: (to) => `${to} कडेन फुडें वचात`, arrive: (to) => `${to} मेरेन पावात`,
  },
  tcy: {
    head: (to) => `${to} ದಿಕ್ಕ್‍ಗ್ ಪೋಲೆ`, left: (to) => `${to} ದಿಕ್ಕ್‍ಗ್ ಎಡತ್ತ್ ತಿರುಗಲೆ`, right: (to) => `${to} ದಿಕ್ಕ್‍ಗ್ ಬಲತ್ತ್ ತಿರುಗಲೆ`,
    around: (to) => `${to} ದಿಕ್ಕ್‍ಗ್ ಮಲ್ಲ್ ತಿರುಗಲೆ`, straight: (to) => `${to} ದಿಕ್ಕ್‍ಗ್ ನೇರ ಪೋಲೆ`, continue: (to) => `${to} ದಿಕ್ಕ್‍ಗ್ ಮುಲ್ಪು ಪೋಲೆ`, arrive: (to) => `${to}ಗ್ ಸೇರಲೆ`,
  },
};

const transitions: Record<DirectionLanguage, {
  enter: (from: string, to: string) => string;
  exit: (from: string, to: string) => string;
  stairs: (from: string, to: string) => string;
  lift: (from: string, to: string) => string;
  ramp: (from: string, to: string) => string;
}> = {
  en: { enter: (a, b) => `Enter at ${a}, then continue to ${b}`, exit: (a, b) => `Exit via ${a}, then head toward ${b}`, stairs: (a, b) => `Take the stairs from ${a} to ${b}`, lift: (a, b) => `Take the lift from ${a} to ${b}`, ramp: (a, b) => `Follow the ramp from ${a} to ${b}` },
  hi: { enter: (a, b) => `${a} से इमारत में प्रवेश करें, फिर ${b} तक जाएँ`, exit: (a, b) => `${a} से इमारत से बाहर निकलें, फिर ${b} की ओर बढ़ें`, stairs: (a, b) => `${a} से ${b} तक सीढ़ियों से जाएँ`, lift: (a, b) => `${a} से ${b} तक लिफ्ट से जाएँ`, ramp: (a, b) => `${a} से ${b} तक रैंप से जाएँ` },
  kn: { enter: (a, b) => `${a} ಮೂಲಕ ಕಟ್ಟಡವನ್ನು ಪ್ರವೇಶಿಸಿ, ನಂತರ ${b}ಗೆ ಸಾಗಿರಿ`, exit: (a, b) => `${a} ಮೂಲಕ ಕಟ್ಟಡದಿಂದ ಹೊರಬಂದು, ನಂತರ ${b} ಕಡೆಗೆ ಸಾಗಿರಿ`, stairs: (a, b) => `${a} ಇಂದ ${b} ವರೆಗೆ ಮೆಟ್ಟಿಲುಗಳಲ್ಲಿ ಹೋಗಿ`, lift: (a, b) => `${a} ಇಂದ ${b} ವರೆಗೆ ಲಿಫ್ಟ್‌ನಲ್ಲಿ ಹೋಗಿ`, ramp: (a, b) => `${a} ಇಂದ ${b} ವರೆಗೆ ರಾಂಪ್ ಮೂಲಕ ಹೋಗಿ` },
  ml: { enter: (a, b) => `${a} വഴി കെട്ടിടത്തിൽ പ്രവേശിച്ച് ${b} ലേക്ക് നീങ്ങുക`, exit: (a, b) => `${a} വഴി കെട്ടിടത്തിൽ നിന്ന് പുറത്തുകടന്ന് ${b} ലക്ഷ്യമാക്കി നീങ്ങുക`, stairs: (a, b) => `${a} ൽ നിന്ന് ${b} വരെ പടികൾ കയറുക`, lift: (a, b) => `${a} ൽ നിന്ന് ${b} വരെ ലിഫ്റ്റിൽ പോകുക`, ramp: (a, b) => `${a} ൽ നിന്ന് ${b} വരെ റാംപിലൂടെ പോകുക` },
  kok: { enter: (a, b) => `${a} वरवीं इमारतींत वचात, मागीर ${b} मेरेन वचात`, exit: (a, b) => `${a} वरवीं इमारतींतल्यान भायर सरात, मागीर ${b} कडेन वचात`, stairs: (a, b) => `${a} थावन ${b} मेरेन जिन्यांतल्यान वचात`, lift: (a, b) => `${a} थावन ${b} मेरेन लिफ्टीन वचात`, ramp: (a, b) => `${a} थावन ${b} मेरेन रॅम्पाचो वापर करात` },
  tcy: { enter: (a, b) => `${a} ದ್ವಾರ ಕಟ್ಟಡೊಗು ಒಳ್‍ಪುಲೆ, ಆಮೆ ${b}ಗ್ ಪೋಲೆ`, exit: (a, b) => `${a} ದ್ವಾರ ಕಟ್ಟಡೊಡ್ದ್ ಬರ್ಪುಲೆ, ಆಮೆ ${b} ದಿಕ್ಕ್‍ಗ್ ಪೋಲೆ`, stairs: (a, b) => `${a} ದ್ದ್ ${b}ಗ್ ಮೆಟ್ಟಿಲುಡ್ ಪೋಲೆ`, lift: (a, b) => `${a} ದ್ದ್ ${b}ಗ್ ಲಿಫ್ಟ್‍ಡ್ ಪೋಲೆ`, ramp: (a, b) => `${a} ದ್ದ್ ${b}ಗ್ ರಾಂಪ್‍ಡ್ ಪೋಲೆ` },
};

const curated: Record<DirectionLanguage, Record<RouteInstructionKey, string>> = {
  en: {
    admin_enter_upper_staircase: 'Enter the Administrative Block and walk toward the upper staircase.',
    admin_steps_into_opening: 'Take the upper staircase. At the top, go through the opening in front of the steps into the corridor.',
    admin_follow_corridor_to_sanjosh: 'Follow the opening corridor to the Sanjosh Hall entrance.',
    ab2_kalam_entrance_ahead: 'At the fifth-floor lift lobby, the Kalam Auditorium entrance is straight ahead.',
    ab1_descend_to_fr_fred: 'Enter Academic Block I, take the stairs down to the basement, and reach the basement landing.',
    ab1_follow_corridor_to_fr_fred: 'Follow the basement corridor to the Fr Fred Memorial Hall entrance.',
  },
  hi: {
    admin_enter_upper_staircase: 'प्रशासनिक ब्लॉक में प्रवेश करें और ऊपर जाने वाली सीढ़ियों की ओर चलें।',
    admin_steps_into_opening: 'ऊपरी सीढ़ियाँ चढ़ें। ऊपर पहुँचकर सीढ़ियों के सामने बने खुले रास्ते से गलियारे में जाएँ।',
    admin_follow_corridor_to_sanjosh: 'खुले गलियारे से Sanjosh Hall के प्रवेश द्वार तक जाएँ।',
    ab2_kalam_entrance_ahead: 'पाँचवीं मंज़िल के लिफ्ट लॉबी से Kalam Auditorium का प्रवेश द्वार सीधे सामने है।',
    ab1_descend_to_fr_fred: 'Academic Block I में प्रवेश करें, सीढ़ियों से बेसमेंट में उतरें और बेसमेंट लैंडिंग तक जाएँ।',
    ab1_follow_corridor_to_fr_fred: 'बेसमेंट के गलियारे से Fr Fred Memorial Hall के प्रवेश द्वार तक जाएँ।',
  },
  kn: {
    admin_enter_upper_staircase: 'ಆಡಳಿತ ಬ್ಲಾಕ್‌ಗೆ ಪ್ರವೇಶಿಸಿ ಮೇಲಿನ ಮೆಟ್ಟಿಲುಗಳ ಕಡೆಗೆ ನಡೆಯಿರಿ.',
    admin_steps_into_opening: 'ಮೇಲಿನ ಮೆಟ್ಟಿಲುಗಳನ್ನು ಏರಿ. ಮೇಲಕ್ಕೆ ತಲುಪಿದಾಗ, ಮೆಟ್ಟಿಲುಗಳ ಎದುರಿನ ತೆರೆಯ ಮೂಲಕ ಕಾರಿಡಾರ್‌ಗೆ ಹೋಗಿ.',
    admin_follow_corridor_to_sanjosh: 'ತೆರೆದ ಕಾರಿಡಾರ್ ಮೂಲಕ Sanjosh Hall ಪ್ರವೇಶದ್ವಾರಕ್ಕೆ ಸಾಗಿರಿ.',
    ab2_kalam_entrance_ahead: 'ಐದನೇ ಮಹಡಿಯ ಲಿಫ್ಟ್ ಲಾಬಿಯಿಂದ Kalam Auditorium ಪ್ರವೇಶದ್ವಾರ ನೇರವಾಗಿ ಎದುರಿಗಿದೆ.',
    ab1_descend_to_fr_fred: 'Academic Block I ಒಳಗೆ ಹೋಗಿ, ಮೆಟ್ಟಿಲುಗಳಲ್ಲಿ ನೆಲಮಾಳಿಗೆಗೆ ಇಳಿದು ಬೇಸ್‌ಮೆಂಟ್ ಲ್ಯಾಂಡಿಂಗ್‌ಗೆ ಸಾಗಿರಿ.',
    ab1_follow_corridor_to_fr_fred: 'ಬೇಸ್‌ಮೆಂಟ್ ಕಾರಿಡಾರ್ ಮೂಲಕ Fr Fred Memorial Hall ಪ್ರವೇಶದ್ವಾರಕ್ಕೆ ನಡೆಯಿರಿ.',
  },
  ml: {
    admin_enter_upper_staircase: 'അഡ്മിനിസ്ട്രേറ്റീവ് ബ്ലോക്കിൽ പ്രവേശിച്ച് മുകളിലേക്കുള്ള പടികളിലേക്ക് നടക്കുക.',
    admin_steps_into_opening: 'മുകളിലെ പടികൾ കയറുക. മുകളിലെത്തുമ്പോൾ പടികൾക്ക് മുന്നിലുള്ള തുറന്ന വഴിയിലൂടെ ഇടനാഴിയിലേക്ക് കടക്കുക.',
    admin_follow_corridor_to_sanjosh: 'തുറന്ന ഇടനാഴിയിലൂടെ Sanjosh Hall പ്രവേശന കവാടത്തിലെത്തുക.',
    ab2_kalam_entrance_ahead: 'അഞ്ചാം നിലയിലെ ലിഫ്റ്റ് ലോബിയിൽ നിന്ന് Kalam Auditorium പ്രവേശന കവാടം നേരെ മുന്നിലാണ്.',
    ab1_descend_to_fr_fred: 'Academic Block I-ൽ പ്രവേശിച്ച് പടികളിലൂടെ ബേസ്മെന്റിലേക്ക് ഇറങ്ങി ബേസ്മെന്റ് ലാൻഡിംഗിലെത്തുക.',
    ab1_follow_corridor_to_fr_fred: 'ബേസ്മെന്റ് ഇടനാഴിയിലൂടെ Fr Fred Memorial Hall പ്രവേശന കവാടത്തിലെത്തുക.',
  },
  kok: {
    admin_enter_upper_staircase: 'प्रशासकीय ब्लॉकांत वचात आनी वरच्या जिन्यां कडेन चलात.',
    admin_steps_into_opening: 'वरचे जिने चडात. वयर पावल्या उपरांत, जिन्यां मुखार आशिल्ल्या उगड्या वाटेन कॉरिडोरांत वचात.',
    admin_follow_corridor_to_sanjosh: 'उगड्या कॉरिडोरांतल्यान Sanjosh Hall च्या प्रवेश दाराक वचात.',
    ab2_kalam_entrance_ahead: 'पाचव्या मजल्याच्या लिफ्ट लॉबींतल्यान Kalam Auditorium चें प्रवेश दार थेट मुखार आसा.',
    ab1_descend_to_fr_fred: 'Academic Block I-ांत वचात, जिन्यांनी बेसमेंटांत उतरात आनी बेसमेंट लँडिंग मेरेन पावात.',
    ab1_follow_corridor_to_fr_fred: 'बेसमेंट कॉरिडोरांतल्यान Fr Fred Memorial Hall च्या प्रवेश दाराक वचात.',
  },
  tcy: {
    admin_enter_upper_staircase: 'ಆಡ್ಮಿನ್ ಬ್ಲಾಕ್‌ಗ್ ಒಳ್‌ಪುಲೆ ಆನಿ ಮೇಲಿನ ಮೆಟ್ಟಿಲು ದಿಕ್ಕ್‌ಗ್ ನಡಪಲೆ.',
    admin_steps_into_opening: 'ಮೇಲಿನ ಮೆಟ್ಟಿಲುಡ್ ಏರಲೆ. ಮೇಲ್ಗ್ ಸೇರ್ದ್, ಮೆಟ್ಟಿಲುಲೆ ಮುಲ್ಪು ಉಂಡು ತೆರದ ದ್ವಾರದ ಮೂಲಕ ಕಾರಿಡಾರ್‌ಗ್ ಪೋಲೆ.',
    admin_follow_corridor_to_sanjosh: 'ತೆರೆದ ಕಾರಿಡಾರ್ ದ್ವಾರ Sanjosh Hall ಪ್ರವೇಶ ದ್ವಾರಗ್ ಪೋಲೆ.',
    ab2_kalam_entrance_ahead: 'ಐದನೇ ಮಹಡಿ ಲಿಫ್ಟ್ ಲಾಬಿದ್ Kalam Auditorium ಪ್ರವೇಶ ದ್ವಾರ ನೇರ ಮುಲ್ಪು ಉಂಡು.',
    ab1_descend_to_fr_fred: 'Academic Block I-ಗ್ ಒಳ್‌ಪುಲೆ, ಮೆಟ್ಟಿಲುಡ್ ಬೇಸ್‌ಮೆಂಟ್‌ಗ್ ಇಳಿದು ಬೇಸ್‌ಮೆಂಟ್ ಲ್ಯಾಂಡಿಂಗ್‌ಗ್ ಪೋಲೆ.',
    ab1_follow_corridor_to_fr_fred: 'ಬೇಸ್‌ಮೆಂಟ್ ಕಾರಿಡಾರ್ ದ್ವಾರ Fr Fred Memorial Hall ಪ್ರವೇಶ ದ್ವಾರಗ್ ಪೋಲೆ.',
  },
};

function applyTemplate(step: RouteStep, language: DirectionLanguage): string | null {
  const text = step.instruction;
  const t = transitions[language];
  const entry = text.match(/^Enter the building at (.*), then continue to (.*)$/);
  if (entry) return t.enter(entry[1], entry[2]);
  const exit = text.match(/^Exit the building via (.*), then head toward (.*)$/);
  if (exit) return t.exit(exit[1], exit[2]);
  for (const [pattern, key] of [
    [/^Take the stairs from (.*) to (.*)$/, 'stairs'],
    [/^Take the lift from (.*) to (.*)$/, 'lift'],
    [/^Follow the ramp from (.*) to (.*)$/, 'ramp'],
  ] as const) {
    const match = text.match(pattern);
    if (match) return t[key](match[1], match[2]);
  }
  const match = text.match(/^(Head toward|Turn left toward|Turn right toward|Turn around toward|Continue straight toward|Continue toward|Arrive at) (.*)$/);
  if (!match) return null;
  const key = ({ 'Head toward': 'head', 'Turn left toward': 'left', 'Turn right toward': 'right', 'Turn around toward': 'around', 'Continue straight toward': 'straight', 'Continue toward': 'continue', 'Arrive at': 'arrive' } as const)[match[1] as keyof typeof movement.en];
  if (!key) return null;
  return movement[language][key](match[2]);
}

export function translateRouteInstruction(step: RouteStep, language: DirectionLanguage): string {
  if (step.instructionKey) return curated[language][step.instructionKey];
  return language === 'en' ? step.instruction : applyTemplate(step, language) ?? step.instruction;
}
