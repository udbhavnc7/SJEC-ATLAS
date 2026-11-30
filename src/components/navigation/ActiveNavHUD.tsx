import { useEffect, useState } from 'react';
import {
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  Compass,
  CheckCircle2,
  AlertTriangle,
  X,
  HelpCircle,
} from 'lucide-react';
import type { Floor, RouteNode } from '@/types/atlas';
import type { ComputedRoute, PositionConfidence, UserPositionState } from '@/types/navigation';
import { Badge } from '@/components/common/Badge';
import { Button } from '@/components/common/Button';
import { Card } from '@/components/common/Card';
import { StepCalibrator } from './StepCalibrator';
import { MessageText } from '@/ui-v2/i18n';
import { useLocale } from '@/ui-v2/i18n';
import { translateRouteInstruction, type DirectionLanguage } from '@/engines/routing/directionTranslations';
import { localizeManeuver } from '@/engines/routing/localizer';
import type { VoiceLanguageCode } from '@/engines/voice/languageRegistry';
import { getVoiceLanguage } from '@/engines/voice/languageRegistry';
import { useVoiceSynthesis } from '@/hooks/useVoiceSynthesis';
import { useVoicePreferences } from '@/hooks/useVoicePreferences';
import { isFeatureEnabled } from '@/config/flags';
import { useScreenWakeLock } from '@/features/voice/hooks/useScreenWakeLock';
import { vibrateForManeuver } from '@/features/voice/haptics';
import { VoiceButton } from '@/features/voice/components/VoiceButton';
import { VoiceCaption } from '@/features/voice/components/VoiceCaption';

interface Props {
  route: ComputedRoute;
  nodes: RouteNode[];
  floors: Floor[];
  position: UserPositionState;
  onConfirmFloor: (node: RouteNode) => void;
  onOpenLostModal: () => void;
  onStop: () => void;
}

const confidenceMeta: Record<PositionConfidence, { label: string; variant: 'confirmed' | 'estimated' | 'unavailable' }> = {
  confirmed: { label: 'Location confirmed', variant: 'confirmed' },
  estimated: { label: 'Estimated location', variant: 'estimated' },
  unavailable: { label: 'Location unavailable', variant: 'unavailable' },
};

export function ActiveNavHUD({
  route,
  nodes,
  floors,
  position,
  onConfirmFloor,
  onOpenLostModal,
  onStop,
}: Props) {
  const [stepIdx, setStepIdx] = useState(0);
  const [manualSteps, setManualSteps] = useState(0);
  const { locale } = useLocale();
  const { preferences: voicePreferences } = useVoicePreferences();
  const voiceEnabled = isFeatureEnabled('voice');
  const { speaking, lastResult, speak, cancel } = useVoiceSynthesis();
  const wakeLock = useScreenWakeLock(voiceEnabled && voicePreferences.keepScreenAwake);

  const steps = route.steps;
  const currentStep = steps[Math.min(stepIdx, Math.max(0, steps.length - 1))];
  const conf = confidenceMeta[position.confidence];

  const currentFloor = currentStep?.floorId
    ? floors.find((f) => f.id === currentStep.floorId)
    : undefined;
  const currentStepNode = currentStep
    ? nodes.find((n) => n.id === currentStep.toNodeId)
    : undefined;
  const destinationNode = nodes.find((n) => n.id === route.destinationNodeId);
  const directionLanguage = locale as DirectionLanguage;
  const spokenText = currentStep ? translateRouteInstruction(currentStep, directionLanguage) : '';
  const fallbackText = currentStep
    ? currentStep.maneuver ? localizeManeuver(currentStep.maneuver, 'en') ?? currentStep.instruction
      : translateRouteInstruction(currentStep, 'en')
    : '';
  const requestedVoiceLanguage: VoiceLanguageCode = locale === 'kn' || locale === 'hi' || locale === 'ml' || locale === 'kok' || locale === 'tcy' ? locale : 'en';
  const voiceLanguage: VoiceLanguageCode = currentStep
    && requestedVoiceLanguage !== 'en'
    && requestedVoiceLanguage !== 'tcy'
    && requestedVoiceLanguage !== 'kok'
    && spokenText === currentStep.instruction
    ? 'en'
    : requestedVoiceLanguage;
  const phraseKey = requestedVoiceLanguage === 'tcy' || requestedVoiceLanguage === 'kok'
    ? undefined
    : currentStep?.maneuver?.messageKey;

  useEffect(() => {
    cancel();
  }, [route.originNodeId, route.destinationNodeId, stepIdx, currentStep?.index, cancel]);

  useEffect(() => {
    if (currentStep?.index === undefined || !voiceEnabled || !voicePreferences.autoSpeakDirections || voicePreferences.captionsOnly) return;
    void speak(spokenText, voiceLanguage, {
      fallbackText,
      fallbackLanguage: voiceLanguage === 'en' ? undefined : 'en',
      phraseKey,
      rate: voicePreferences.speechRate,
    });
  }, [route.destinationNodeId, stepIdx, currentStep?.index, voiceEnabled, voicePreferences.autoSpeakDirections, voicePreferences.captionsOnly, voicePreferences.speechRate, spokenText, fallbackText, voiceLanguage, phraseKey, speak]);

  useEffect(() => {
    if (stepIdx > 0 && voiceEnabled && voicePreferences.hapticsEnabled) vibrateForManeuver(currentStep?.maneuver);
  }, [stepIdx, voiceEnabled, voicePreferences.hapticsEnabled, currentStep?.maneuver]);

  useEffect(() => () => cancel(), [cancel]);

  return (
    <div
      className="fixed inset-0 z-40 flex flex-col bg-canvas text-ink-primary overflow-y-auto"
      role="region"
      aria-label="Active navigation"
    >
      {/* Top Bar */}
      <header className="flex items-center justify-between gap-2 border-b border-subtle bg-surface px-4 py-3">
        <div className="min-w-0">
          <p className="text-[11px] uppercase tracking-wide text-ink-muted"><MessageText source={"Navigating to"} /></p>
          <p className="text-sm font-semibold text-ink-primary truncate">
            {destinationNode?.label ?? route.destinationNodeId}
          </p>
        </div>
        <Button variant="secondary" size="sm" className="min-h-[44px]" onClick={onStop}>
          <X className="h-4 w-4" /> <MessageText source={"Stop"} /></Button>
      </header>

      {/* Main HUD Content */}
      <div className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-between gap-4 p-4">
        <div className="space-y-4">
          {/* Location Confidence Pill */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Badge variant={conf.variant}>
              {position.confidence === 'confirmed' ? (
                <CheckCircle2 className="h-3.5 w-3.5 mr-1" />
              ) : (
                <AlertTriangle className="h-3.5 w-3.5 mr-1" />
              )}
              {conf.label}
            </Badge>
            <span className="tabular-nums text-xs text-ink-muted">
              <MessageText source={"Step"} afterSpace />{Math.min(stepIdx + 1, steps.length)} <MessageText source={"of"} afterSpace />{steps.length}
            </span>
          </div>
          {voiceEnabled && voicePreferences.keepScreenAwake && (
            <p className="text-center text-xs text-ink-muted" role="status">
              {wakeLock.active ? <MessageText source="Screen wake lock is active for this route." /> : !wakeLock.supported ? <MessageText source="Screen wake lock is not supported here. Keep the screen on manually." /> : <MessageText source="Requesting screen wake lock…" />}
            </p>
          )}

          {/* Primary Direction Card */}
          {currentStep && (
            <Card className="space-y-4 border-atlas-accent/40 bg-surface p-5">
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-atlas-accent text-white">
                  <ArrowUp className="h-6 w-6" />
                </div>
                <div className="min-w-0">
                  <span className="tabular-nums text-xl font-bold text-atlas-accent">
                    <MessageText source={"In"} afterSpace />{currentStep.distanceMeters} <MessageText source={"m"} /></span>
                  {currentStep.transitionType && (
                    <span className="ml-2 inline-block rounded-full bg-elevated px-2.5 py-0.5 text-[11px] font-medium capitalize text-ink-secondary">
                      {currentStep.transitionType.replace('_', ' ')}
                    </span>
                  )}
                </div>
              </div>

              <VoiceCaption
                text={spokenText}
                spokenLanguage={lastResult?.spokenLanguage ? getVoiceLanguage(lastResult.spokenLanguage).nativeName : undefined}
                className="text-xl font-bold leading-snug"
              />
              {voiceEnabled && !voicePreferences.captionsOnly && (
                <div className="flex flex-wrap items-center gap-2">
                  <VoiceButton
                    state={speaking ? 'speaking' : lastResult?.status === 'captions_only' ? 'unsupported' : 'idle'}
                    label={speaking ? 'Stop spoken instruction' : 'Read instruction aloud'}
                    onClick={() => {
                      if (speaking) cancel();
                      else void speak(spokenText, voiceLanguage, {
                        fallbackText,
                        fallbackLanguage: voiceLanguage === 'en' ? undefined : 'en',
                        phraseKey,
                        rate: voicePreferences.speechRate,
                      });
                    }}
                  />
                  {lastResult?.status === 'captions_only' && <p className="text-xs text-ink-muted"><MessageText source="No matching device voice or reviewed audio clip is available. Read the caption above." /></p>}
                  {lastResult?.status === 'fallback_voice' && <p className="text-xs text-ink-muted"><MessageText source="This instruction was spoken in English because the selected language voice is not installed." /></p>}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                {currentFloor && currentStepNode && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="min-h-[44px]"
                    onClick={() => onConfirmFloor(currentStepNode)}
                  >
                    <Compass className="h-4 w-4 text-atlas-confirmed" />
                    <MessageText source={"I&apos;m on"} afterSpace />{currentFloor.label}
                  </Button>
                )}

                <div className="flex items-center gap-2 ml-auto">
                  <Button
                    variant="outline"
                    size="sm"
                    className="min-h-[44px] min-w-[44px]"
                    disabled={stepIdx === 0}
                    aria-label="Previous instruction"
                    onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    className="min-h-[44px]"
                    disabled={stepIdx >= steps.length - 1}
                    onClick={() => setStepIdx((i) => Math.min(steps.length - 1, i + 1))}
                  >
                    <MessageText source={"Next"} afterSpace /><ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </Card>
          )}

          {/* Honest Status Caption */}
          <p className="text-center text-xs text-ink-muted">
            {position.confidence === 'confirmed'
              ? 'Anchored to verified landmark/floor. Tap "I\'m lost" if you take a wrong turn.'
              : 'Preview mode — confirm a floor or QR checkpoint if your position is off.'}
          </p>

          {/* Collapsible Step Calibration */}
          <StepCalibrator
            stepCount={manualSteps}
            onManualStep={() => setManualSteps((s) => s + 1)}
          />
        </div>

        {/* Thumb-friendly Bottom Recovery Trigger */}
        <div className="pt-2 pb-2">
          <Button
            variant="outline"
            size="lg"
            className="w-full min-h-[50px] border-amber-500/50 text-ink-primary"
            onClick={onOpenLostModal}
          >
            <HelpCircle className="h-5 w-5 text-atlas-estimated" />
            <MessageText source={"I&apos;m lost / Confirm location"} /></Button>
        </div>
      </div>
    </div>
  );
}
