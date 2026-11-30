import { useState } from 'react';
import { ArrowRight, Languages, MapPin } from 'lucide-react';
import { UI_LANGUAGES, getOnboardingPreferences, savePreferredLanguage, type UiLanguageCode } from './languages';
import { getLocaleSummary, MessageText, useLocale } from './i18n';

export function LanguageFirstOnboarding({ onComplete }: { onComplete: () => void }) {
  const { locale, setLocale, translate } = useLocale();
  const [preferences, setPreferences] = useState(() => {
    const saved = getOnboardingPreferences();
    return saved.complete ? saved : { ...saved, preferredLanguage: locale };
  });
  const [open, setOpen] = useState(() => !getOnboardingPreferences().complete);

  if (!open) return null;

  const continueToMap = () => {
    savePreferredLanguage(preferences.preferredLanguage, true);
    setLocale(preferences.preferredLanguage);
    setOpen(false);
    onComplete();
  };

  return (
    <div className="atlas-v2-onboarding-backdrop">
      <section className="atlas-v2-onboarding" role="dialog" aria-modal="true" aria-labelledby="atlas-v2-onboarding-title">
        <div className="atlas-v2-onboarding__brand">
          <MapPin aria-hidden="true" size={20} />
          <span><MessageText source="SJEC ATLAS · VAMANJOOR" /></span>
        </div>
        <p className="atlas-v2__eyebrow"><MessageText source="Before you explore" /></p>
        <h1 id="atlas-v2-onboarding-title"><MessageText source="Choose your preferred language" /></h1>
        <p className="atlas-v2__copy">
          <MessageText source="This preference is used for the interface and campus directions. Untranslated interface text uses English." />
        </p>

        <fieldset className="atlas-v2-onboarding__languages">
          <legend><Languages aria-hidden="true" size={16} /> <MessageText source="Language" /></legend>
          {UI_LANGUAGES.map((language) => (
            <button
              key={language.code}
              type="button"
              className="atlas-v2-onboarding__language"
              aria-pressed={preferences.preferredLanguage === language.code}
              onClick={() => setPreferences((current) => ({ ...current, preferredLanguage: language.code as UiLanguageCode }))}
            >
              <span className="atlas-v2-onboarding__language-name">{language.nativeName}<small>{language.code.toUpperCase()} · {translate(language.tier === 'stable' ? 'Stable' : 'Beta')}</small></span>
              {getLocaleSummary(language.code).status === 'native_reviewed' && <span className="atlas-v2-onboarding__language-note"><MessageText source="Native reviewed" /></span>}
              {getLocaleSummary(language.code).status === 'draft' && <span className="atlas-v2-onboarding__language-note"><MessageText source="Draft" /></span>}
              {getLocaleSummary(language.code).status === 'not_started' && <span className="atlas-v2-onboarding__language-note"><MessageText source="Not translated yet" /></span>}
            </button>
          ))}
        </fieldset>

        <p className="atlas-v2__caption">
          <MessageText source="Tulu and Konkani interface text is awaiting native-speaker review." />{' '}
          <MessageText source="Tulu and Konkani route instructions use English until native-reviewed wording is available." />{' '}
          <MessageText source="You can change this later in Settings." />
        </p>
        <button type="button" className="atlas-v2-button" data-variant="primary" onClick={continueToMap}>
          <MessageText source="Continue to campus map" /> <ArrowRight aria-hidden="true" size={17} />
        </button>
      </section>
    </div>
  );
}
