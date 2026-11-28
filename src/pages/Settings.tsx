import { ThemeToggle } from '@/components/common/ThemeToggle';
import { Card } from '@/components/common/Card';
import { HonestFallback } from '@/components/common/HonestFallback';

export default function SettingsPage() {
  return (
    <div className="mx-auto max-w-2xl p-4 space-y-6">
      <h1 className="text-xl font-bold text-ink-primary">Settings</h1>

      <Card className="space-y-3">
        <h2 className="text-sm font-semibold text-ink-primary">Appearance</h2>
        <ThemeToggle />
      </Card>

      <Card className="space-y-3">
        <h2 className="text-sm font-semibold text-ink-primary">Default Routing Preference</h2>
        <HonestFallback message="Routing preferences coming in Sprint 1B" />
      </Card>

      <Card className="space-y-3">
        <h2 className="text-sm font-semibold text-ink-primary">About SJEC ATLAS</h2>
        <p className="text-sm text-ink-secondary">
          <strong>SJEC ATLAS</strong> — Every corner of SJEC. One clear direction.
        </p>
        <p className="text-xs text-ink-muted">
          Campus navigation, indoor wayfinding, shop/menu discovery, and official department/staff directory
          for St Joseph Engineering College, Mangaluru.
        </p>
        <p className="text-xs text-ink-muted mt-2">
          Data sources: SJEC official website, campus surveys (pending), and administrator-verified records.
          Sample/unverified data is clearly labeled.
        </p>
        <p className="text-xs text-ink-muted mt-2">
          Version 0.1.0 · Phase 0 + Sprint 1A
        </p>
      </Card>
    </div>
  );
}
