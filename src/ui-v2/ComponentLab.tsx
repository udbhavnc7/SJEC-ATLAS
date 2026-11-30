import { useEffect, useMemo, useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import {
  BottomSheet,
  Button,
  Chip,
  DepartmentCard,
  EmptyState,
  ErrorState,
  FloorSwitcher,
  InstructionCard,
  LanguagePicker,
  MenuItemRow,
  OfflineBanner,
  PlaceCard,
  ResultRow,
  RouteSummary,
  SearchField,
  Skeleton,
  Toast,
  VerificationBadge,
  VoiceButton,
} from './components';
import { getUiLanguage, preloadUiLanguageFont, type UiLanguageCode } from './languages';
import type { BottomSheetSnap } from './components';
import './tokens.css';

const floorExamples = ['Ground', 'First', 'Second'] as const;

export default function ComponentLab() {
  const initialLanguage = useMemo(
    () => getUiLanguage(new URLSearchParams(window.location.search).get('lang')),
    []
  );
  const initialTheme = useMemo(
    () => new URLSearchParams(window.location.search).get('theme') === 'dark' ? 'dark' : 'light',
    []
  );
  const [theme, setTheme] = useState<'light' | 'dark'>(initialTheme);
  const [languageCode, setLanguageCode] = useState<UiLanguageCode>(initialLanguage.code);
  const [selectedFloor, setSelectedFloor] = useState<string>(floorExamples[0]);
  const [sheetSnap, setSheetSnap] = useState<BottomSheetSnap>('peek');
  const [searchValue, setSearchValue] = useState('');
  const [notice, setNotice] = useState('');
  const [showToast, setShowToast] = useState(true);
  const [voiceState, setVoiceState] = useState<'idle' | 'listening'>('idle');
  const language = useMemo(() => getUiLanguage(languageCode), [languageCode]);

  useEffect(() => {
    return preloadUiLanguageFont(language);
  }, [language]);

  return (
    <div
      className="atlas-v2"
      data-testid="atlas-v2-root"
      data-theme={theme}
      data-language={language.code}
      lang={language.code}
    >
      <div className="atlas-v2__layout">
        <header className="atlas-v2__header">
          <p className="atlas-v2__eyebrow">SJEC ATLAS · UI V2</p>
          <div className="atlas-v2__toolbar">
            <div>
              <h1 className="atlas-v2__title">Design system component lab</h1>
              <p className="atlas-v2__description">
                A standalone preview of accessible building blocks. Existing campus screens and map geometry are unchanged.
              </p>
            </div>
            <div className="atlas-v2__actions" role="group" aria-label="Preview theme">
              <Button
                variant={theme === 'light' ? 'primary' : 'secondary'}
                aria-pressed={theme === 'light'}
                onClick={() => setTheme('light')}
              >
                <Sun aria-hidden="true" size={17} /> Light
              </Button>
              <Button
                variant={theme === 'dark' ? 'primary' : 'secondary'}
                aria-pressed={theme === 'dark'}
                onClick={() => setTheme('dark')}
              >
                <Moon aria-hidden="true" size={17} /> Dark
              </Button>
            </div>
          </div>
          <LanguagePicker value={language.code} onChange={setLanguageCode} />
        </header>

        <main>
          <section className="atlas-v2__section" aria-labelledby="atlas-v2-type-title">
            <h2 id="atlas-v2-type-title" className="atlas-v2__section-title">Multilingual typography</h2>
            <p className="atlas-v2__caption">
              Specimen only. Tulu and Konkani examples check Kannada-script shaping; they are not translated interface or route text.
            </p>
            <div
              className="atlas-v2__specimen"
              data-testid="language-specimen"
              data-script={language.script}
              lang={language.code}
              style={{ fontFamily: `'${language.fontFamily}', 'Noto Sans Variable', system-ui, sans-serif` }}
            >
              <p>{language.specimen}</p>
            </div>
            {language.specimenNote && <p className="atlas-v2__caption">{language.specimenNote}</p>}
            <div className="atlas-v2__row">
              <span className="atlas-v2__stress-control" data-testid="language-chip"><Chip selected>{language.specimen}</Chip></span>
              <span className="atlas-v2__stress-control" data-testid="language-button"><Button variant="primary">{language.specimen}</Button></span>
            </div>
          </section>

          <section className="atlas-v2__section" aria-labelledby="atlas-v2-controls-title">
            <h2 id="atlas-v2-controls-title" className="atlas-v2__section-title">Controls and inputs</h2>
            <div className="atlas-v2__grid">
              <div className="atlas-v2__panel atlas-v2__stack">
                <h3 className="atlas-v2__panel-title">Buttons and filters</h3>
                <div className="atlas-v2__row">
                  <Button variant="primary" onClick={() => setNotice('Primary action selected.')}>Primary action</Button>
                  <Button variant="secondary">Secondary</Button>
                  <Button variant="ghost">Quiet action</Button>
                  <Button variant="danger">Remove</Button>
                </div>
                <div className="atlas-v2__row">
                  <Chip selected>All</Chip><Chip>Food</Chip><Chip>Shops</Chip><Chip>Departments</Chip>
                </div>
              </div>
              <div className="atlas-v2__panel atlas-v2__stack">
                <h3 className="atlas-v2__panel-title">Search and voice preview</h3>
                <SearchField
                  label="Search blocks, rooms, or services"
                  placeholder="Type a place or room number"
                  value={searchValue}
                  onChange={setSearchValue}
                />
                <VoiceButton
                  state={voiceState}
                  onClick={() => setVoiceState((state) => state === 'idle' ? 'listening' : 'idle')}
                />
              </div>
            </div>
          </section>

          <section className="atlas-v2__section" aria-labelledby="atlas-v2-discovery-title">
            <h2 id="atlas-v2-discovery-title" className="atlas-v2__section-title">Discovery and verification</h2>
            <div className="atlas-v2__grid">
              <PlaceCard
                name="SJEC Cafeteria"
                category="Food and drinks"
                location="West campus Canteen & Stationery block (NH-169 roadside)"
                status="needs-review"
                onNavigate={() => setNotice('Map actions are connected in a later screen work order.')}
              />
              <DepartmentCard
                name="Computer Science & Engineering"
                detail="Academic Block III · Fifth Floor"
                status="needs-review"
              />
              <div className="atlas-v2__panel atlas-v2__stack">
                <h3 className="atlas-v2__panel-title">Result row</h3>
                <ResultRow
                  title="CS01 / NoSQL / SSCD Lab (Room 3502)"
                  detail="Academic Block III · Fifth Floor"
                  onSelect={() => setNotice('Selected Room 3502 result preview.')}
                />
                <MenuItemRow name="Menu item preview" description="Details pending confirmation" priceLabel="Price unconfirmed" />
              </div>
            </div>
            <div className="atlas-v2__row" aria-label="Verification states">
              <VerificationBadge status="verified" />
              <VerificationBadge status="needs-review" />
              <VerificationBadge status="unverified" />
              <VerificationBadge status="unavailable" />
            </div>
          </section>

          <section className="atlas-v2__section" aria-labelledby="atlas-v2-navigation-title">
            <h2 id="atlas-v2-navigation-title" className="atlas-v2__section-title">Navigation and sheet patterns</h2>
            <div className="atlas-v2__grid">
              <div className="atlas-v2__panel atlas-v2__stack">
                <h3 className="atlas-v2__panel-title">Floor switcher</h3>
                <FloorSwitcher floors={floorExamples} selected={selectedFloor} onSelect={setSelectedFloor} />
              </div>
              <RouteSummary
                origin="Your location"
                destination="Selected place"
                summary="Verified route details appear here when a supported route is available."
              />
              <BottomSheet title="Place preview sheet" snap={sheetSnap} onSnapChange={setSheetSnap}>
                <p className="atlas-v2__copy">The selected place summary appears here.</p>
                <Button variant="primary">Open place</Button>
              </BottomSheet>
              <InstructionCard instruction="Verified step-by-step instructions appear here after a route is selected." />
            </div>
          </section>

          <section className="atlas-v2__section" aria-labelledby="atlas-v2-states-title">
            <h2 id="atlas-v2-states-title" className="atlas-v2__section-title">Feedback and loading states</h2>
            <div className="atlas-v2__grid">
              <div className="atlas-v2__stack">
                {showToast && <Toast message="Component preview is ready." onDismiss={() => setShowToast(false)} />}
                <OfflineBanner message="You are offline. Saved campus information remains available." />
                <Skeleton label="Loading place details preview" />
              </div>
              <EmptyState title="No saved places yet" description="Saved places will appear here." />
              <ErrorState title="Could not load this preview" description="Try again when your connection is available." />
            </div>
          </section>

          {notice && <Toast message={notice} onDismiss={() => setNotice('')} />}
        </main>

        <footer className="atlas-v2__footer">
          Tokens, fonts, and components are isolated under the UI V2 feature flag. Tulu and Konkani route translations remain pending native review.
        </footer>
      </div>
    </div>
  );
}
