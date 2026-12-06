import { useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronUp,
  Compass,
  Flag,
  Footprints,
  Headphones,
  HelpCircle,
  LoaderCircle,
  Mic,
  MicOff,
  Minus,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { RouteNode } from '@/types/atlas';
import type { ComputedRoute, RouteStep } from '@/types/navigation';
import { formatRouteNumber } from '@/engines/routing/localizer';
import { getDirectionLanguageInUse, type DirectionLanguage } from '@/engines/routing/directionTranslations';
import { getVoiceLanguage } from '@/engines/voice/languageRegistry';
import type { VoiceButtonState } from '@/features/voice/components/VoiceButton';
import { MessageText, useLocale } from '@/ui-v2/i18n';
import { WalkLanguageChip } from './WalkLanguageChip';
import { WalkProgressStrip } from './WalkProgressStrip';
import { WALK_CONFIDENCE_META } from './walkLandmarks';
import { isDecisionStep, type WalkSession } from './walkSession';

interface Props {
  session: WalkSession;
  route: ComputedRoute;
  currentStep: RouteStep;
  spokenText: string;
  spokenLanguage?: string;
  landmarkLabel: string | null;
  voiceEnabled: boolean;
  voiceButtonState: VoiceButtonState;
  voiceSupported: boolean;
  online: boolean;
  captionsOnly: boolean;
  autoSpeak: boolean;
  hapticsEnabled: boolean;
  keepScreenAwake: boolean;
  wakeLockActive: boolean;
  wakeLockSupported: boolean;
  speechRate: number;
  lastHeard: string;
  voiceNotice: string | null;
  phraseReported: boolean;
  nearingDecision: boolean;
  timeoutStage: 0 | 1 | 2;
  showDisclosure: boolean;
  stepCount: number;
  motionSupported: boolean;
  motionEnabled: boolean;
  calibrating: boolean;
  calibrationSteps: number;
  calibrationTargetSteps: number;
  nodes: readonly RouteNode[];
  onConfirmStep: () => void;
  onRepeat: () => void;
  onBack: () => void;
  onOpenLost: () => void;
  onStop: () => void;
  onMicToggle: () => void;
  onAcceptDisclosure: () => void;
  onCancelDisclosure: () => void;
  onSubmitEditedHeard: (text: string) => void;
  onReportWrongPhrase: () => void;
  onChangeLanguage: (language: DirectionLanguage) => void;
  onToggleHandsFree: (enabled: boolean) => void;
  onToggleCaptionsOnly: (enabled: boolean) => void;
  onToggleAutoSpeak: (enabled: boolean) => void;
  onToggleHaptics: (enabled: boolean) => void;
  onToggleKeepAwake: (enabled: boolean) => void;
  onChangeSpeechRate: (rate: number) => void;
  onManualStep: () => void;
  onAdjustStride: (stride: number) => void;
  onToggleMotion: () => void;
  onStartCalibration: () => void;
  onFinishCalibration: () => void;
  onCancelCalibration: () => void;
}

export function WalkActiveView({
  session,
  route,
  currentStep,
  spokenText,
  spokenLanguage,
  landmarkLabel,
  voiceEnabled,
  voiceButtonState,
  voiceSupported,
  online,
  captionsOnly,
  autoSpeak,
  hapticsEnabled,
  keepScreenAwake,
  wakeLockActive,
  wakeLockSupported,
  speechRate,
  lastHeard,
  voiceNotice,
  phraseReported,
  nearingDecision,
  timeoutStage,
  showDisclosure,
  stepCount,
  motionSupported,
  motionEnabled,
  calibrating,
  calibrationSteps,
  calibrationTargetSteps,
  nodes,
  onConfirmStep,
  onRepeat,
  onBack,
  onOpenLost,
  onStop,
  onMicToggle,
  onAcceptDisclosure,
  onCancelDisclosure,
  onSubmitEditedHeard,
  onReportWrongPhrase,
  onChangeLanguage,
  onToggleHandsFree,
  onToggleCaptionsOnly,
  onToggleAutoSpeak,
  onToggleHaptics,
  onToggleKeepAwake,
  onChangeSpeechRate,
  onManualStep,
  onAdjustStride,
  onToggleMotion,
  onStartCalibration,
  onFinishCalibration,
  onCancelCalibration,
}: Props) {
  const { translate } = useLocale();
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [editingHeard, setEditingHeard] = useState(false);
  const [editedText, setEditedText] = useState('');
  const [earphoneTipDismissed, setEarphoneTipDismissed] = useState(false);

  const confidence = WALK_CONFIDENCE_META[session.confidence];
  const destinationNode = nodes.find((node) => node.id === route.destinationNodeId);
  const isFinalStep = session.currentStepIndex >= route.steps.length - 1;
  const requiresConfirmation = isDecisionStep(currentStep);
  const actualLanguage = getDirectionLanguageInUse(session.language);
  const displayDistance = currentStep.maneuver
    ? currentStep.maneuver.distanceMeters
    : currentStep.distanceMeters;
  const isBetaFallback = session.language === 'tcy' || session.language === 'kok';

  const micLabel =
    voiceButtonState === 'listening'
      ? 'Listening… tap to stop'
      : voiceButtonState === 'speaking'
        ? 'Tap to interrupt and speak'
        : 'Speak command';

  const micIcon =
    voiceButtonState === 'listening' ? (
      <MicOff className="h-7 w-7" aria-hidden="true" />
    ) : voiceButtonState === 'processing' ? (
      <LoaderCircle className="h-7 w-7 animate-spin" aria-hidden="true" />
    ) : voiceButtonState === 'speaking' ? (
      <Volume2 className="h-7 w-7" aria-hidden="true" />
    ) : voiceButtonState === 'unsupported' || voiceButtonState === 'error' ? (
      <VolumeX className="h-7 w-7" aria-hidden="true" />
    ) : (
      <Mic className="h-7 w-7" aria-hidden="true" />
    );

  return (
    <div
      className="fixed inset-0 z-40 flex flex-col overflow-y-auto bg-canvas text-ink-primary"
      role="region"
      aria-label={translate('Walk with me')}
    >
      <header className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-subtle bg-surface/95 px-4 py-3 backdrop-blur-sm">
        <div className="flex min-w-0 items-center gap-2">
          <span
            className={[
              'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold',
              session.confidence === 'confirmed'
                ? 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-200'
                : session.confidence === 'estimated'
                  ? 'bg-amber-500/15 text-amber-800 dark:text-amber-200'
                  : 'bg-elevated text-ink-secondary',
            ].join(' ')}
          >
            {session.confidence === 'confirmed' ? (
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <MessageText source={confidence.label} />
          </span>
        </div>

        <div className="flex items-center gap-2">
          <WalkLanguageChip language={session.language} onChange={onChangeLanguage} />
          <button
            type="button"
            onClick={onStop}
            aria-label={translate('Stop walk')}
            className="inline-flex min-h-10 items-center gap-1 rounded-full border border-subtle bg-surface px-3 text-xs font-semibold text-ink-secondary hover:bg-elevated"
          >
            <X className="h-4 w-4" aria-hidden="true" />
            <MessageText source="Stop" />
          </button>
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-between gap-4 px-4 pb-6 pt-4">
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2 px-1 text-xs text-ink-muted">
            <span className="truncate font-medium text-ink-secondary">
              <MessageText source="To" afterSpace />
              {destinationNode?.label ?? route.destinationNodeId}
            </span>
            {session.handsFree && (
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-elevated px-2 py-0.5 text-[11px] font-semibold text-atlas-accent">
                <Headphones className="h-3 w-3" aria-hidden="true" />
                <MessageText source="Hands-free" />
              </span>
            )}
          </div>

          <WalkProgressStrip session={session} steps={route.steps} />

          {isBetaFallback && (
            <p role="status" className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-900 dark:text-amber-100">
              <MessageText
                source="This language has no native-reviewed route instructions yet. Showing English instructions."
              />
            </p>
          )}

          {!isBetaFallback && actualLanguage !== 'en' && (
            <p role="status" className="rounded-xl border border-sky-500/30 bg-sky-500/10 px-3 py-2 text-xs text-sky-900 dark:text-sky-100">
              <MessageText source="Draft route text · verify with campus signs." />
            </p>
          )}

          {session.handsFree && !earphoneTipDismissed && (
            <div className="flex items-start justify-between gap-2 rounded-xl border border-subtle bg-surface px-3 py-2 text-xs text-ink-secondary">
              <span className="flex items-start gap-2">
                <Headphones className="mt-0.5 h-3.5 w-3.5 shrink-0 text-atlas-accent" aria-hidden="true" />
                <MessageText source="Use earphones in noisy areas. Hands-free listens after each instruction." />
              </span>
              <button
                type="button"
                onClick={() => setEarphoneTipDismissed(true)}
                aria-label={translate('Dismiss tip')}
                className="shrink-0 text-ink-muted hover:text-ink-primary"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          )}

          <section
            aria-label={translate('Current direction')}
            className="space-y-3 rounded-3xl border border-subtle bg-surface p-5 shadow-sm"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {displayDistance && displayDistance > 0 ? (
                  <span className="rounded-full bg-elevated px-3 py-1 text-sm font-bold tabular-nums text-atlas-accent">
                    {formatRouteNumber(displayDistance, session.language)}{' '}
                    <MessageText source="m" />
                  </span>
                ) : null}
                {currentStep.transitionType && (
                  <span className="rounded-full bg-elevated px-2.5 py-1 text-[11px] font-semibold capitalize text-ink-secondary">
                    {currentStep.transitionType.replace('_', ' ')}
                  </span>
                )}
              </div>
              {(!voiceEnabled || captionsOnly) && (
                <span className="inline-flex items-center gap-1 rounded-full bg-elevated px-2.5 py-0.5 text-[11px] font-medium text-ink-muted">
                  <VolumeX className="h-3 w-3" aria-hidden="true" />
                  <MessageText source="Captions active" />
                </span>
              )}
            </div>

            <div aria-live="polite" aria-atomic="true" className="space-y-1.5">
              {spokenLanguage && (
                <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
                  <MessageText source="Spoken in" afterSpace />
                  {spokenLanguage}
                </p>
              )}
              <p className="text-xl font-bold leading-relaxed text-ink-primary sm:text-2xl">
                {spokenText}
              </p>
            </div>

            {requiresConfirmation && landmarkLabel && (
              <p className="rounded-xl bg-elevated/70 px-3 py-2 text-xs text-ink-secondary">
                <MessageText
                  source={
                    nearingDecision
                      ? 'You should be nearing {landmark}. Confirm when ready.'
                      : 'Decision point: confirm when you reach {landmark}.'
                  }
                  params={{ landmark: landmarkLabel }}
                />
              </p>
            )}

            {timeoutStage === 1 && (
              <p role="status" className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-900 dark:text-amber-100">
                <MessageText source="Still on this step? Tap Confirm when you reach the next landmark." />
              </p>
            )}

            {timeoutStage >= 2 && (
              <div role="status" className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-xs text-amber-900 dark:text-amber-100">
                <span><MessageText source="Need help finding your spot?" /></span>
                <div className="flex gap-2">
                  <button type="button" onClick={onRepeat} className="font-semibold underline">
                    <MessageText source="Repeat" />
                  </button>
                  <button type="button" onClick={onOpenLost} className="font-semibold underline">
                    <MessageText source="I'm lost" />
                  </button>
                </div>
              </div>
            )}

            {lastHeard && (
              <div className="space-y-2 rounded-xl border border-subtle bg-elevated/50 px-3 py-2 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-ink-secondary">
                    <MessageText source="Heard:" afterSpace />
                    <strong className="font-semibold text-ink-primary">{lastHeard}</strong>
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setEditedText(lastHeard);
                        setEditingHeard((value) => !value);
                      }}
                      className="font-semibold text-atlas-accent hover:underline"
                    >
                      <MessageText source="Edit" />
                    </button>
                    <button
                      type="button"
                      disabled={phraseReported}
                      onClick={onReportWrongPhrase}
                      className="inline-flex items-center gap-1 font-medium text-ink-muted hover:text-ink-primary disabled:opacity-50"
                    >
                      <Flag className="h-3 w-3" aria-hidden="true" />
                      <MessageText source={phraseReported ? 'Reported' : 'Wrong phrase'} />
                    </button>
                  </div>
                </div>
                {editingHeard && (
                  <form
                    onSubmit={(event) => {
                      event.preventDefault();
                      if (editedText.trim()) onSubmitEditedHeard(editedText.trim());
                      setEditingHeard(false);
                    }}
                    className="flex gap-2"
                  >
                    <input
                      type="text"
                      value={editedText}
                      onChange={(event) => setEditedText(event.target.value)}
                      aria-label={translate('Edit recognised phrase')}
                      className="min-h-10 flex-1 rounded-lg border border-subtle bg-surface px-2.5 text-xs text-ink-primary"
                    />
                    <button
                      type="submit"
                      className="min-h-10 rounded-lg bg-atlas-accent px-3 text-xs font-semibold text-white"
                    >
                      <MessageText source="Apply" />
                    </button>
                  </form>
                )}
              </div>
            )}

            {voiceNotice && (
              <p role="status" className="text-xs text-ink-secondary">
                {voiceNotice}
              </p>
            )}
          </section>
        </div>

        <div className="space-y-3">
          {voiceEnabled && (
            <div className="flex flex-col items-center gap-2">
              <button
                type="button"
                onClick={onMicToggle}
                disabled={!voiceSupported || !online}
                aria-label={translate(micLabel)}
                aria-pressed={voiceButtonState === 'listening'}
                data-state={voiceButtonState}
                className={[
                  'flex h-20 w-20 items-center justify-center rounded-full border-2 shadow-lg transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-atlas-accent disabled:cursor-not-allowed disabled:opacity-45',
                  voiceButtonState === 'listening'
                    ? 'border-rose-500 bg-rose-600 text-white'
                    : voiceButtonState === 'speaking'
                      ? 'border-atlas-accent bg-elevated text-atlas-accent'
                      : 'border-atlas-accent bg-surface text-atlas-accent hover:bg-elevated',
                ].join(' ')}
              >
                {micIcon}
              </button>
              <span className="text-xs font-medium text-ink-muted">
                {!online ? (
                  <MessageText source="Offline — use touch buttons below." />
                ) : !voiceSupported ? (
                  <MessageText source="Voice input is unavailable in this browser. Use touch buttons below." />
                ) : (
                  <MessageText source={micLabel} />
                )}
              </span>
            </div>
          )}

          <button
            type="button"
            onClick={onConfirmStep}
            className="inline-flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-atlas-accent px-5 text-base font-bold text-white shadow-lg shadow-atlas-accent/20 transition-transform active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atlas-accent focus-visible:ring-offset-2"
          >
            <Check className="h-5 w-5" aria-hidden="true" />
            <MessageText source={isFinalStep ? 'Confirm arrival' : 'Confirm & next'} />
          </button>

          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={onBack}
              disabled={session.currentStepIndex === 0}
              className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-subtle bg-surface px-3 text-xs font-semibold text-ink-secondary hover:bg-elevated disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              <MessageText source="Back" />
            </button>
            <button
              type="button"
              onClick={onRepeat}
              className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-subtle bg-surface px-3 text-xs font-semibold text-ink-secondary hover:bg-elevated"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              <MessageText source="Repeat" />
            </button>
            <button
              type="button"
              onClick={onOpenLost}
              className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-subtle bg-surface px-3 text-xs font-semibold text-ink-secondary hover:bg-elevated"
            >
              <HelpCircle className="h-4 w-4 text-amber-600 dark:text-amber-300" aria-hidden="true" />
              <MessageText source="I'm lost" />
            </button>
          </div>

          <div className="rounded-2xl border border-subtle bg-surface">
            <button
              type="button"
              onClick={() => setOptionsOpen((open) => !open)}
              aria-expanded={optionsOpen}
              className="flex min-h-11 w-full items-center justify-between px-4 text-xs font-semibold text-ink-secondary hover:text-ink-primary"
            >
              <span className="inline-flex items-center gap-2">
                <SlidersHorizontal className="h-4 w-4 text-atlas-accent" aria-hidden="true" />
                <MessageText source="Walk options & step calibration" />
              </span>
              {optionsOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </button>

            {optionsOpen && (
              <div className="space-y-3 border-t border-subtle px-4 py-3 text-xs">
                {voiceEnabled && (
                  <>
                    <label className="flex items-center justify-between gap-3">
                      <span>
                        <span className="block font-semibold text-ink-primary">
                          <MessageText source="Hands-free (earphones)" />
                        </span>
                        <span className="block text-[11px] text-ink-muted">
                          <MessageText source="Listen briefly after each instruction." />
                        </span>
                      </span>
                      <input
                        type="checkbox"
                        checked={session.handsFree}
                        disabled={!voiceSupported || !online}
                        onChange={(event) => onToggleHandsFree(event.currentTarget.checked)}
                        className="h-5 w-5 accent-atlas-accent"
                      />
                    </label>

                    <label className="flex items-center justify-between gap-3">
                      <span>
                        <span className="block font-semibold text-ink-primary">
                          <MessageText source="Use screen reader instead of voice" />
                        </span>
                        <span className="block text-[11px] text-ink-muted">
                          <MessageText source="Shows live captions without speaking audio." />
                        </span>
                      </span>
                      <input
                        type="checkbox"
                        checked={captionsOnly}
                        onChange={(event) => onToggleCaptionsOnly(event.currentTarget.checked)}
                        className="h-5 w-5 accent-atlas-accent"
                      />
                    </label>

                    <label className="flex items-center justify-between gap-3">
                      <span className="font-semibold text-ink-primary">
                        <MessageText source="Speak each step automatically" />
                      </span>
                      <input
                        type="checkbox"
                        checked={autoSpeak}
                        disabled={captionsOnly}
                        onChange={(event) => onToggleAutoSpeak(event.currentTarget.checked)}
                        className="h-5 w-5 accent-atlas-accent"
                      />
                    </label>

                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-ink-primary">
                        <MessageText source="Speech speed" />
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onChangeSpeechRate(speechRate - 0.15)}
                          className="min-h-9 rounded-lg border border-subtle px-2.5 font-medium"
                        >
                          <MessageText source="Slower" />
                        </button>
                        <span className="min-w-12 text-center font-semibold tabular-nums">
                          {speechRate.toFixed(2)}×
                        </span>
                        <button
                          type="button"
                          onClick={() => onChangeSpeechRate(speechRate + 0.15)}
                          className="min-h-9 rounded-lg border border-subtle px-2.5 font-medium"
                        >
                          <MessageText source="Faster" />
                        </button>
                      </div>
                    </div>
                  </>
                )}

                <label className="flex items-center justify-between gap-3">
                  <span className="font-semibold text-ink-primary">
                    <MessageText source="Haptic turn cues" />
                  </span>
                  <input
                    type="checkbox"
                    checked={hapticsEnabled}
                    onChange={(event) => onToggleHaptics(event.currentTarget.checked)}
                    className="h-5 w-5 accent-atlas-accent"
                  />
                </label>

                <label className="flex items-center justify-between gap-3">
                  <span>
                    <span className="block font-semibold text-ink-primary">
                      <MessageText source="Keep screen awake" />
                    </span>
                    <span className="block text-[11px] text-ink-muted">
                      {wakeLockActive ? (
                        <MessageText source="Wake lock active." />
                      ) : !wakeLockSupported ? (
                        <MessageText source="Not supported in this browser." />
                      ) : (
                        <MessageText source="Active while walking." />
                      )}
                    </span>
                  </span>
                  <input
                    type="checkbox"
                    checked={keepScreenAwake}
                    onChange={(event) => onToggleKeepAwake(event.currentTarget.checked)}
                    className="h-5 w-5 accent-atlas-accent"
                  />
                </label>

                <div className="space-y-2 border-t border-subtle pt-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-ink-primary">
                      <Footprints className="h-3.5 w-3.5 text-atlas-accent" aria-hidden="true" />
                      <MessageText source="Step estimate & stride" />
                    </span>
                    <span className="tabular-nums text-ink-muted">
                      {stepCount} <MessageText source="steps" /> · {session.strideMeters.toFixed(2)}{' '}
                      <MessageText source="m" />
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        aria-label={translate('Decrease step length')}
                        onClick={() => onAdjustStride(session.strideMeters - 0.05)}
                        className="flex h-9 w-9 items-center justify-center rounded-lg border border-subtle"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="min-w-14 text-center font-semibold tabular-nums">
                        {session.strideMeters.toFixed(2)} <MessageText source="m" />
                      </span>
                      <button
                        type="button"
                        aria-label={translate('Increase step length')}
                        onClick={() => onAdjustStride(session.strideMeters + 0.05)}
                        className="flex h-9 w-9 items-center justify-center rounded-lg border border-subtle"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={onManualStep}
                        className="min-h-9 rounded-lg border border-subtle bg-elevated px-3 font-semibold text-ink-primary"
                      >
                        <MessageText source="+1 step" />
                      </button>
                      {motionSupported && (
                        <button
                          type="button"
                          onClick={onToggleMotion}
                          className="min-h-9 rounded-lg border border-subtle px-2.5 font-medium text-ink-secondary"
                        >
                          <MessageText source={motionEnabled ? 'Pause sensor' : 'Use step sensor'} />
                        </button>
                      )}
                    </div>
                  </div>

                  {!calibrating ? (
                    <button
                      type="button"
                      onClick={onStartCalibration}
                      className="inline-flex items-center gap-1.5 font-semibold text-atlas-accent hover:underline"
                    >
                      <Compass className="h-3.5 w-3.5" aria-hidden="true" />
                      <MessageText source="Calibrate with 10 normal steps" />
                    </button>
                  ) : (
                    <div className="space-y-2 rounded-xl bg-elevated/70 p-2.5">
                      <p className="text-[11px] text-ink-secondary">
                        <MessageText
                          source="Walk {target} normal steps (or tap +1 step), then tap Finish. Recorded: {count}"
                          params={{ target: calibrationTargetSteps, count: calibrationSteps }}
                        />
                      </p>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={onFinishCalibration}
                          className="min-h-9 rounded-lg bg-atlas-accent px-3 font-semibold text-white"
                        >
                          <MessageText source="Finish calibration" />
                        </button>
                        <button
                          type="button"
                          onClick={onCancelCalibration}
                          className="min-h-9 rounded-lg border border-subtle px-3 font-medium text-ink-secondary"
                        >
                          <MessageText source="Cancel" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {showDisclosure && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="walk-mic-disclosure-title"
        >
          <div className="w-full max-w-md space-y-3 rounded-2xl border border-subtle bg-surface p-5 shadow-xl">
            <h2 id="walk-mic-disclosure-title" className="text-base font-bold text-ink-primary">
              <MessageText source="Before using the microphone" />
            </h2>
            <p className="text-xs leading-relaxed text-ink-secondary">
              <MessageText source="Your browser's speech service may process voice audio. SJEC ATLAS does not store audio or location history." />
            </p>
            <div className="flex flex-wrap justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onCancelDisclosure}
                className="min-h-10 rounded-xl border border-subtle px-3 text-xs font-medium text-ink-secondary hover:bg-elevated"
              >
                <MessageText source="Cancel" />
              </button>
              <button
                type="button"
                onClick={onAcceptDisclosure}
                className="min-h-10 rounded-xl bg-atlas-accent px-4 text-xs font-semibold text-white hover:opacity-90"
              >
                <MessageText source="Continue with microphone" />
              </button>
            </div>
          </div>
        </div>
      )}

      <span className="sr-only">{getVoiceLanguage(session.language).englishName}</span>
    </div>
  );
}
