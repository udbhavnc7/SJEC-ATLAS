import { useState } from 'react';
import { ArrowRight, Languages, MapPin } from 'lucide-react';
import { UI_LANGUAGES, getOnboardingPreferences, savePreferredLanguage, type UiLanguageCode } from './languages';

export function LanguageFirstOnboarding({ onComplete }: { onComplete: () => void }) {
  const [preferences, setPreferences] = useState(getOnboardingPreferences);
  const [open, setOpen] = useState(() => !getOnboardingPreferences().complete);

  if (!open) return null;

  const continueToMap = () => {
    savePreferredLanguage(preferences.preferredLanguage, true);
    setOpen(false);
    onComplete();
  };

  return (
    <div className="atlas-v2-onboarding-backdrop">
      <section className="atlas-v2-onboarding" role="dialog" aria-modal="true" aria-labelledby="atlas-v2-onboarding-title">
        <div className="atlas-v2-onboarding__brand">
          <MapPin aria-hidden="true" size={20} />
          <span>SJEC ATLAS · VAMANJOOR</span>
        </div>
        <p className="atlas-v2__eyebrow">Before you explore</p>
        <h1 id="atlas-v2-onboarding-title">Choose your preferred language</h1>
        <p className="atlas-v2__copy">
          This preference is used for campus directions where reviewed translations are available. The map interface currently uses English.
        </p>

        <fieldset className="atlas-v2-onboarding__languages">
          <legend><Languages aria-hidden="true" size={16} /> Language</legend>
          {UI_LANGUAGES.map((language) => (
            <button
              key={language.code}
              type="button"
              className="atlas-v2-onboarding__language"
              aria-pressed={preferences.preferredLanguage === language.code}
              onClick={() => setPreferences((current) => ({ ...current, preferredLanguage: language.code as UiLanguageCode }))}
            >
              <span className="atlas-v2-onboarding__language-name">{language.nativeName}<small>{language.code.toUpperCase()}</small></span>
              {language.specimenNote && <span className="atlas-v2-onboarding__language-note">English fallback · native review pending</span>}
            </button>
          ))}
        </fieldset>

        <p className="atlas-v2__caption">
          Tulu and Konkani directions use English until native-reviewed wording is available. You can change this preference later in Settings.
        </p>
        <button type="button" className="atlas-v2-button" data-variant="primary" onClick={continueToMap}>
          Continue to campus map <ArrowRight aria-hidden="true" size={17} />
        </button>
      </section>
    </div>
  );
}
