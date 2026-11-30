import { Minus, Plus } from 'lucide-react';
import type { RoutePreference } from '@/types/navigation';
import { ThemeToggle } from '@/components/common/ThemeToggle';
import { Card } from '@/components/common/Card';
import { Button } from '@/components/common/Button';
import { usePreferences } from '@/hooks/usePreferences';
import { cn } from '@/lib/utils';
import { UI_LANGUAGES, getOnboardingPreferences, savePreferredLanguage, type UiLanguageCode } from '@/ui-v2/languages';
import { useUiV2Shell } from '@/ui-v2/ShellContext';
import { useState } from 'react';

const routeOptions: Array<{ value: RoutePreference; label: string; description: string }> = [
  { value: 'fastest', label: 'Fastest', description: 'Shortest walking time across campus paths' },
  { value: 'avoid_stairs', label: 'Avoid stairs', description: 'Prefer lifts & ramps (step-free where verified)' },
  { value: 'avoid_lifts', label: 'Avoid lifts', description: 'Use staircases during peak class hours or outages' },
  { value: 'covered', label: 'Covered', description: 'Prefer covered walkways where verified' },
];

export default function SettingsPage() {
  const { prefs, setDefaultRoutePreference, setStepLengthMeters, setReducedMotion } = usePreferences();
  const inUiV2Shell = useUiV2Shell();
  const [preferredLanguage, setPreferredLanguage] = useState(getOnboardingPreferences().preferredLanguage);

  return (
    <div className="mx-auto max-w-2xl p-4 space-y-5">
      <h1 className="text-xl font-bold text-ink-primary">Settings</h1>

      {/* Appearance & Themes */}
      <Card className="space-y-3">
        <div>
          <h2 className="text-sm font-semibold text-ink-primary">Theme &amp; Appearance</h2>
          <p className="text-xs text-ink-muted">Pick a campus palette or switch between light, dark, and system mode.</p>
        </div>
        <ThemeToggle showPalettes />
      </Card>

      {inUiV2Shell && (
        <Card className="space-y-3">
          <div>
            <h2 className="text-sm font-semibold text-ink-primary">Preferred directions language</h2>
            <p className="text-xs text-ink-muted">Used when opening directions. The app interface is currently in English.</p>
          </div>
          <label className="sr-only" htmlFor="preferred-directions-language">Preferred directions language</label>
          <select
            id="preferred-directions-language"
            value={preferredLanguage}
            onChange={(event) => {
              const code = event.currentTarget.value as UiLanguageCode;
              setPreferredLanguage(code);
              savePreferredLanguage(code);
            }}
            className="atlas-v2-select"
          >
            {UI_LANGUAGES.map((language) => (
              <option key={language.code} value={language.code}>{language.nativeName}</option>
            ))}
          </select>
          <p className="text-xs text-ink-muted">
            Tulu and Konkani directions use English until native-reviewed wording is available.
          </p>
        </Card>
      )}

      {/* Default Routing Preference */}
      <Card className="space-y-3">
        <div>
          <h2 className="text-sm font-semibold text-ink-primary">Default Routing Preference</h2>
          <p className="text-xs text-ink-muted">Pre-selected when opening campus directions.</p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2" role="radiogroup" aria-label="Default routing preference">
          {routeOptions.map((opt) => {
            const active = prefs.defaultRoutePreference === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setDefaultRoutePreference(opt.value)}
                className={cn(
                  'rounded-lg border p-3 text-left transition-colors min-h-[56px]',
                  active
                    ? 'border-atlas-accent bg-atlas-accent/10'
                    : 'border-subtle bg-elevated/50 hover:bg-elevated'
                )}
              >
                <div className="text-sm font-medium text-ink-primary">{opt.label}</div>
                <div className="text-xs text-ink-muted mt-0.5">{opt.description}</div>
              </button>
            );
          })}
        </div>
      </Card>

      {/* Step-Length Calibration Preview */}
      <Card className="space-y-3">
        <div>
          <h2 className="text-sm font-semibold text-ink-primary">Step Length Calibration</h2>
          <p className="text-xs text-ink-muted">
            Used for optional indoor step-assisted walking estimation (default 0.70 m).
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            size="sm"
            className="min-h-[44px] min-w-[44px]"
            aria-label="Decrease step length"
            onClick={() => setStepLengthMeters(prefs.stepLengthMeters - 0.05)}
          >
            <Minus className="h-4 w-4" />
          </Button>
          <span className="tabular-nums text-base font-semibold text-ink-primary min-w-[72px] text-center">
            {prefs.stepLengthMeters.toFixed(2)} m
          </span>
          <Button
            variant="outline"
            size="sm"
            className="min-h-[44px] min-w-[44px]"
            aria-label="Increase step length"
            onClick={() => setStepLengthMeters(prefs.stepLengthMeters + 0.05)}
          >
            <Plus className="h-4 w-4" />
          </Button>
        </div>
      </Card>

      {/* Accessibility */}
      <Card className="flex items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold text-ink-primary">Reduced Motion</h2>
          <p className="text-xs text-ink-muted">Minimize animations and panel transitions.</p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={prefs.reducedMotion}
          aria-label="Toggle reduced motion"
          onClick={() => setReducedMotion(!prefs.reducedMotion)}
          className={cn(
            'relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors',
            prefs.reducedMotion ? 'bg-atlas-accent' : 'bg-elevated border border-subtle'
          )}
        >
          <span
            className={cn(
              'inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform',
              prefs.reducedMotion ? 'translate-x-6' : 'translate-x-1'
            )}
          />
        </button>
      </Card>

      {/* About & Data Sources */}
      <Card className="space-y-2.5">
        <h2 className="text-sm font-semibold text-ink-primary">About SJEC ATLAS & Data Sources</h2>
        <p className="text-sm text-ink-secondary">
          <strong>SJEC ATLAS</strong> — Every corner of SJEC. One clear direction.
        </p>
        <p className="text-xs text-ink-muted">
          Campus map, indoor wayfinding, shop/menu discovery, and official department/staff directory
          for St Joseph Engineering College (SJEC), Mangaluru.
        </p>
        <div className="rounded-lg bg-elevated p-3 text-xs text-ink-secondary space-y-1">
          <p>
            <strong>Truthfulness Policy:</strong> Records marked <em>Sample data</em> or <em>Needs review</em> await physical campus survey or official verification. Unconfirmed prices, hours, and private staff numbers are never fabricated.
          </p>
          <p className="text-ink-muted">
            Version 0.1.0 · Phase 1 Sprint 1B
          </p>
        </div>
      </Card>
    </div>
  );
}
