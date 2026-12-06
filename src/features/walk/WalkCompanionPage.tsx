import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { isFeatureEnabled } from '@/config/flags';
import { computeRoute } from '@/engines/routing/astar';
import {
  translateRouteInstruction,
  type DirectionLanguage,
} from '@/engines/routing/directionTranslations';
import { localizeManeuver, localizeRouteMessage } from '@/engines/routing/localizer';
import { getVoiceLanguage, type VoiceLanguageCode } from '@/engines/voice/languageRegistry';
import { parseNlu, type NluResult } from '@/engines/voice/nlu';
import { vibrateForManeuver } from '@/features/voice/haptics';
import { useScreenWakeLock } from '@/features/voice/hooks/useScreenWakeLock';
import { recordWrongPhrase } from '@/features/voice/nlu/wrongPhraseLog';
import { useOnlineStatus } from '@/hooks/useOnlineStatus';
import { usePreferences } from '@/hooks/usePreferences';
import { useSavedPlaces } from '@/hooks/useSavedPlaces';
import { useVoicePreferences } from '@/hooks/useVoicePreferences';
import { useVoiceRecognition } from '@/hooks/useVoiceRecognition';
import { useVoiceSynthesis } from '@/hooks/useVoiceSynthesis';
import { dataService } from '@/services/dataService';
import { getSpeechRecognitionErrorMessage } from '@/services/voiceRecognition';
import type { CampusPlace, RouteEdge, RouteNode } from '@/types/atlas';
import type { ComputedRoute, RoutePreference } from '@/types/navigation';
import { MessageText, useLocale } from '@/ui-v2/i18n';
import { WalkActiveView } from './WalkActiveView';
import { WalkArrivalView } from './WalkArrivalView';
import { WalkRecoverySheet } from './WalkRecoverySheet';
import { WalkSetup } from './WalkSetup';
import { walkActionFromNlu } from './walkCommands';
import { arrivalSummary, stepLandmarkPrompt, stepTimeoutMs } from './walkLandmarks';
import {
  advanceWalkSession,
  createWalkSession,
  currentWalkStep,
  recordWalkEstimate,
  regressWalkSession,
  resyncWalkSession,
  setWalkHandsFree,
  setWalkLanguage,
  setWalkStride,
  walkDistanceRemainingMeters,
  walkRouteKey,
  type WalkSession,
} from './walkSession';
import { clearWalkSession, loadWalkSession, saveWalkSession } from './walkSessionStore';
import { useWalkStepTracker } from './useWalkStepTracker';

const VALID_MODES = new Set<RoutePreference>(['fastest', 'avoid_stairs', 'avoid_lifts', 'covered']);
const DEFAULT_ORIGIN = 'node-main-gate';
const DEFAULT_DEST = 'node-ab3-rm-3502';

function toDirectionLanguage(locale: string): DirectionLanguage {
  if (locale === 'hi' || locale === 'kn' || locale === 'ml' || locale === 'tcy' || locale === 'kok') {
    return locale;
  }
  return 'en';
}

export default function WalkCompanionPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { locale } = useLocale();
  const { prefs, setStepLengthMeters } = usePreferences();
  const { preferences: voicePreferences, update: updateVoicePreferences } = useVoicePreferences();
  const { isSaved, toggleSave } = useSavedPlaces();
  const online = useOnlineStatus();
  const voiceEnabled = isFeatureEnabled('voice');

  const [nodes, setNodes] = useState<RouteNode[]>([]);
  const [edges, setEdges] = useState<RouteEdge[]>([]);
  const [places, setPlaces] = useState<CampusPlace[]>([]);
  const [loading, setLoading] = useState(true);

  const [storedSession, setStoredSession] = useState<WalkSession | null>(() => loadWalkSession());
  const [activeSession, setActiveSession] = useState<WalkSession | null>(null);
  const [setupNotice, setSetupNotice] = useState<string | undefined>(undefined);
  const [lostOpen, setLostOpen] = useState(false);
  const [lastHeard, setLastHeard] = useState('');
  const [lastNlu, setLastNlu] = useState<NluResult | null>(null);
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);
  const [phraseReported, setPhraseReported] = useState(false);
  const [nearingDecision, setNearingDecision] = useState(false);
  const [timeoutStage, setTimeoutStage] = useState<0 | 1 | 2>(0);
  const [showDisclosure, setShowDisclosure] = useState(false);
  const [hasDisclosure, setHasDisclosure] = useState(() => {
    try {
      return localStorage.getItem('atlas.voice.disclosure.v1') === 'accepted';
    } catch {
      return false;
    }
  });
  const [autoSpeakWalk, setAutoSpeakWalk] = useState(
    () => !voicePreferences.captionsOnly
  );
  const resumedOnceRef = useRef(false);
  const repeatTickRef = useRef(0);
  const [repeatTick, setRepeatTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    Promise.all([dataService.getRouteGraph(), dataService.getPlaces()]).then(([graph, placeList]) => {
      if (cancelled) return;
      setNodes(graph.nodes);
      setEdges(graph.edges);
      setPlaces(placeList);
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const paramOrigin = searchParams.get('from');
  const paramDest = searchParams.get('to');
  const paramMode = searchParams.get('mode') as RoutePreference | null;

  const originId = paramOrigin ?? DEFAULT_ORIGIN;
  const destinationId = paramDest ?? DEFAULT_DEST;
  const preference: RoutePreference =
    paramMode && VALID_MODES.has(paramMode) ? paramMode : prefs.defaultRoutePreference;

  // Automatically resume a persisted walk session on refresh unless explicit differing route params were passed.
  useEffect(() => {
    if (loading || resumedOnceRef.current) return;
    resumedOnceRef.current = true;
    if (!storedSession) return;
    const hasExplicitRoute = Boolean(paramOrigin && paramDest);
    const matchesExplicit =
      !hasExplicitRoute ||
      (storedSession.originNodeId === paramOrigin &&
        storedSession.destinationNodeId === paramDest &&
        (!paramMode || storedSession.preference === paramMode));
    if (!matchesExplicit) return;
    const restoredRoute = computeRoute(
      nodes,
      edges,
      storedSession.originNodeId,
      storedSession.destinationNodeId,
      storedSession.preference
    );
    if (
      restoredRoute.status === 'ok' &&
      walkRouteKey(
        restoredRoute.originNodeId,
        restoredRoute.destinationNodeId,
        restoredRoute.preference,
        restoredRoute.steps.length
      ) === storedSession.routeKey
    ) {
      setActiveSession(storedSession);
    }
  }, [edges, loading, nodes, paramDest, paramMode, paramOrigin, storedSession]);

  // Persist active walk session continuously so refreshes keep the exact step and confidence.
  useEffect(() => {
    if (!activeSession) return;
    if (activeSession.status === 'stopped') {
      clearWalkSession();
      setStoredSession(null);
      return;
    }
    saveWalkSession(activeSession);
    setStoredSession(activeSession);
  }, [activeSession]);

  const setupRoute = useMemo<ComputedRoute | null>(() => {
    if (nodes.length === 0) return null;
    return computeRoute(nodes, edges, originId, destinationId, preference);
  }, [edges, nodes, originId, destinationId, preference]);

  const activeRoute = useMemo<ComputedRoute | null>(() => {
    if (!activeSession || nodes.length === 0) return null;
    const computed = computeRoute(
      nodes,
      edges,
      activeSession.originNodeId,
      activeSession.destinationNodeId,
      activeSession.preference
    );
    return computed.status === 'ok' ? computed : null;
  }, [activeSession, edges, nodes]);

  const currentStep = useMemo(
    () => (activeSession && activeRoute ? currentWalkStep(activeSession, activeRoute.steps) : undefined),
    [activeRoute, activeSession]
  );

  const hasCoveredEdges = useMemo(
    () =>
      edges.some(
        (edge) =>
          edge.connectionType === 'outdoor_path' &&
          edge.covered === true &&
          edge.verification.status === 'verified'
      ),
    [edges]
  );

  const { speaking, lastResult, speak, cancel } = useVoiceSynthesis();
  const wakeLock = useScreenWakeLock(
    Boolean(
      activeSession?.status === 'walking' &&
        (activeSession.handsFree || (voiceEnabled && voicePreferences.keepScreenAwake))
    )
  );

  const activeLanguage: DirectionLanguage = activeSession?.language ?? toDirectionLanguage(locale);
  const effectiveVoiceLanguage: VoiceLanguageCode =
    activeLanguage === 'tcy' || activeLanguage === 'kok' ? 'en' : activeLanguage;

  const spokenText = useMemo(() => {
    if (!currentStep) return '';
    return translateRouteInstruction(currentStep, activeLanguage);
  }, [activeLanguage, currentStep]);

  const fallbackText = useMemo(() => {
    if (!currentStep) return '';
    return currentStep.maneuver
      ? localizeManeuver(currentStep.maneuver, 'en') ?? currentStep.instruction
      : translateRouteInstruction(currentStep, 'en');
  }, [currentStep]);

  const speakUtterance = useCallback(
    async (
      text: string,
      language: VoiceLanguageCode,
      options: { fallbackText?: string; phraseKey?: string; allowListenAfter?: boolean } = {}
    ) => {
      if (!voiceEnabled || voicePreferences.captionsOnly || !text.trim()) return;
      const result = await speak(text, language, {
        fallbackText: options.fallbackText,
        fallbackLanguage: language === 'en' ? undefined : 'en',
        phraseKey: options.phraseKey,
        rate: voicePreferences.speechRate,
      });
      return result;
    },
    [speak, voiceEnabled, voicePreferences.captionsOnly, voicePreferences.speechRate]
  );

  const handleConfirmStep = useCallback(() => {
    if (!activeSession || !activeRoute) return;
    cancel();
    setNearingDecision(false);
    setTimeoutStage(0);
    setVoiceNotice(null);
    const result = advanceWalkSession(activeSession, activeRoute.steps, 'user_confirmation');
    if (result.outcome === 'advanced' || result.outcome === 'arrived') {
      setActiveSession(result.session);
    }
  }, [activeRoute, activeSession, cancel]);

  const handleBack = useCallback(() => {
    if (!activeSession) return;
    cancel();
    setNearingDecision(false);
    setTimeoutStage(0);
    setVoiceNotice(null);
    setActiveSession(regressWalkSession(activeSession));
  }, [activeSession, cancel]);

  const handleRepeat = useCallback(() => {
    if (!activeSession || !currentStep) return;
    cancel();
    setTimeoutStage(0);
    repeatTickRef.current += 1;
    setRepeatTick(repeatTickRef.current);
  }, [activeSession, cancel, currentStep]);

  const handleStop = useCallback(() => {
    cancel();
    clearWalkSession();
    setStoredSession(null);
    setActiveSession(null);
    setLastHeard('');
    setVoiceNotice(null);
    setNearingDecision(false);
    setTimeoutStage(0);
  }, [cancel]);

  const applyVoiceCommand = useCallback(
    (transcriptText: string) => {
      if (!activeSession || !activeRoute) return;
      const trimmed = transcriptText.trim();
      if (!trimmed) return;
      setLastHeard(trimmed);
      setPhraseReported(false);
      setTimeoutStage(0);

      let nlu = parseNlu(trimmed, activeSession.language);
      let action = walkActionFromNlu(nlu);
      if (action.type === 'unknown' && activeSession.language !== 'en') {
        const enNlu = parseNlu(trimmed, 'en');
        const enAction = walkActionFromNlu(enNlu);
        if (enAction.type !== 'unknown') {
          nlu = enNlu;
          action = enAction;
        }
      }
      setLastNlu(nlu);

      switch (action.type) {
        case 'confirm':
          handleConfirmStep();
          return;
        case 'back':
          handleBack();
          return;
        case 'repeat':
          handleRepeat();
          return;
        case 'slower': {
          const nextRate = Math.max(0.7, Math.round((voicePreferences.speechRate - 0.15) * 100) / 100);
          updateVoicePreferences({ speechRate: nextRate });
          const msg = `Speech speed ${nextRate.toFixed(2)}×`;
          setVoiceNotice(msg);
          void speakUtterance(msg, 'en');
          return;
        }
        case 'faster': {
          const nextRate = Math.min(1.3, Math.round((voicePreferences.speechRate + 0.15) * 100) / 100);
          updateVoicePreferences({ speechRate: nextRate });
          const msg = `Speech speed ${nextRate.toFixed(2)}×`;
          setVoiceNotice(msg);
          void speakUtterance(msg, 'en');
          return;
        }
        case 'where_am_i': {
          const remaining = walkDistanceRemainingMeters(activeRoute.steps, activeSession);
          const anchor = activeSession.lastConfirmedNodeId
            ? nodes.find((node) => node.id === activeSession.lastConfirmedNodeId)?.label
            : nodes.find((node) => node.id === currentStep?.fromNodeId)?.label;
          const summary = anchor
            ? `Near ${anchor}. ${remaining} metres remaining.`
            : `${remaining} metres remaining. Confidence: ${activeSession.confidence}.`;
          setVoiceNotice(summary);
          void speakUtterance(summary, 'en');
          return;
        }
        case 'lost':
          setLostOpen(true);
          void speakUtterance(
            localizeRouteMessage('lost.prompt', effectiveVoiceLanguage, {}) ??
              "Let's find where you are. Pick a nearby landmark or scan a QR checkpoint.",
            effectiveVoiceLanguage
          );
          return;
        case 'stop':
          handleStop();
          return;
        case 'change_language': {
          setActiveSession((prev) => (prev ? setWalkLanguage(prev, action.language) : prev));
          const langMeta = getVoiceLanguage(action.language);
          setVoiceNotice(`Switched guidance language to ${langMeta.nativeName}.`);
          return;
        }
        case 'help': {
          const helpText = 'Say next, repeat, back, slower, faster, where am I, I am lost, or stop.';
          setVoiceNotice(helpText);
          void speakUtterance(helpText, 'en');
          return;
        }
        case 'unknown':
          setVoiceNotice('Did not recognise a walk command. Tap a button below or edit what was heard.');
      }
    },
    [
      activeRoute,
      activeSession,
      currentStep?.fromNodeId,
      effectiveVoiceLanguage,
      handleBack,
      handleConfirmStep,
      handleRepeat,
      handleStop,
      nodes,
      speakUtterance,
      updateVoicePreferences,
      voicePreferences.speechRate,
    ]
  );

  const recognition = useVoiceRecognition({
    language: activeSession?.language ?? 'en',
    continuous: false,
    onResult: (result) => {
      if (!result.isFinal) {
        setLastHeard(result.transcript);
        return;
      }
      applyVoiceCommand(result.transcript);
    },
    onError: (err) => {
      setVoiceNotice(getSpeechRecognitionErrorMessage(err));
    },
  });

  // Speak instruction on step change, language switch, repeat, or arrival, and auto-listen when hands-free is on.
  useEffect(() => {
    if (!activeSession || !activeRoute) return;
    if (activeSession.status === 'arrived') {
      const arrival = arrivalSummary(activeRoute, nodes, places);
      if (voiceEnabled && voicePreferences.hapticsEnabled) {
        vibrateForManeuver({
          id: 'arrive',
          kind: 'arrive',
          fromNodeId: activeRoute.destinationNodeId,
          toNodeId: activeRoute.destinationNodeId,
          messageKey: 'arrive.entrance',
          params: { place: arrival.destinationLabel },
          confidence: 'high',
        });
      }
      if (voiceEnabled && autoSpeakWalk && !voicePreferences.captionsOnly) {
        const text =
          localizeRouteMessage('arrive.entrance', activeSession.language, {
            place: arrival.destinationLabel,
          }) ?? `You have reached ${arrival.destinationLabel}.`;
        void speak(text, effectiveVoiceLanguage, {
          fallbackText: `You have reached ${arrival.destinationLabel}.`,
          fallbackLanguage: effectiveVoiceLanguage === 'en' ? undefined : 'en',
          phraseKey: activeSession.language === 'tcy' || activeSession.language === 'kok' ? undefined : 'arrive.entrance',
          rate: voicePreferences.speechRate,
        });
      }
      return;
    }

    if (!currentStep) return;
    if (activeSession.currentStepIndex > 0 && voiceEnabled && voicePreferences.hapticsEnabled) {
      vibrateForManeuver(currentStep.maneuver);
    }
    if (!voiceEnabled || !autoSpeakWalk || voicePreferences.captionsOnly) return;

    let cancelled = false;
    const phraseKey =
      activeSession.language === 'tcy' || activeSession.language === 'kok'
        ? undefined
        : currentStep.maneuver?.messageKey;

    void speak(spokenText, effectiveVoiceLanguage, {
      fallbackText,
      fallbackLanguage: effectiveVoiceLanguage === 'en' ? undefined : 'en',
      phraseKey,
      rate: voicePreferences.speechRate,
    }).then(() => {
      if (
        cancelled ||
        !activeSession.handsFree ||
        !recognition.supported ||
        !online ||
        !hasDisclosure ||
        lostOpen
      ) {
        return;
      }
      recognition.start();
    });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    activeSession?.status,
    activeSession?.currentStepIndex,
    activeSession?.language,
    activeSession?.handsFree,
    repeatTick,
    autoSpeakWalk,
    voicePreferences.captionsOnly,
    voicePreferences.speechRate,
  ]);

  useEffect(() => () => cancel(), [cancel]);

  // Gentle timeout re-prompts while waiting for walker progress.
  useEffect(() => {
    if (!activeSession || activeSession.status !== 'walking' || !currentStep || lostOpen) {
      return;
    }
    const firstMs = stepTimeoutMs(currentStep);
    const firstTimer = window.setTimeout(() => {
      setTimeoutStage(1);
    }, firstMs);
    const secondTimer = window.setTimeout(() => {
      setTimeoutStage(2);
    }, firstMs * 2);
    return () => {
      window.clearTimeout(firstTimer);
      window.clearTimeout(secondTimer);
    };
  }, [activeSession, currentStep, lostOpen]);

  const handleStepDelta = useCallback(
    (deltaMeters: number) => {
      if (!activeSession || !activeRoute || activeSession.status !== 'walking') return;
      const estimate = recordWalkEstimate(activeSession, activeRoute.steps, deltaMeters);
      setNearingDecision(estimate.nearing && estimate.requiresConfirmation);
      if (estimate.session !== activeSession) {
        setActiveSession(estimate.session);
      }
    },
    [activeRoute, activeSession]
  );

  const stepTracker = useWalkStepTracker({
    strideMeters: activeSession?.strideMeters ?? prefs.stepLengthMeters,
    active: activeSession?.status === 'walking',
    onDistanceDelta: handleStepDelta,
    onCalibrateStride: (stride) => {
      setStepLengthMeters(stride);
      setActiveSession((prev) => (prev ? setWalkStride(prev, stride) : prev));
    },
  });

  const handleMicToggle = () => {
    cancel();
    setVoiceNotice(null);
    if (recognition.listening) {
      recognition.stop();
      return;
    }
    if (!hasDisclosure) {
      setShowDisclosure(true);
      return;
    }
    recognition.start();
  };

  const handleRecoverySelect = (
    node: RouteNode,
    source: 'qr_checkpoint' | 'landmark_confirmation'
  ) => {
    if (!activeSession || !activeRoute) return;
    cancel();
    setTimeoutStage(0);
    setNearingDecision(false);
    const resync = resyncWalkSession(activeSession, activeRoute.steps, node.id, source);
    if (resync.matched) {
      setActiveSession(resync.session);
      setVoiceNotice(`Location confirmed at ${node.label}.`);
      return;
    }
    if (node.id === activeSession.destinationNodeId) {
      setActiveSession({
        ...activeSession,
        status: 'arrived',
        confidence: 'confirmed',
        lastConfirmedNodeId: node.id,
        currentStepIndex: Math.max(0, activeRoute.steps.length - 1),
      });
      return;
    }
    const rerouted = computeRoute(
      nodes,
      edges,
      node.id,
      activeSession.destinationNodeId,
      activeSession.preference
    );
    if (rerouted.status !== 'ok') {
      setVoiceNotice(`No connected mapped route from ${node.label} to destination yet.`);
      return;
    }
    const next = createWalkSession({
      originNodeId: rerouted.originNodeId,
      destinationNodeId: rerouted.destinationNodeId,
      preference: rerouted.preference,
      totalSteps: rerouted.steps.length,
      language: activeSession.language,
      strideMeters: activeSession.strideMeters,
    });
    setActiveSession({
      ...next,
      confidence: 'confirmed',
      lastConfirmedNodeId: node.id,
      handsFree: activeSession.handsFree,
    });
    setVoiceNotice(`Route updated from ${node.label}.`);
  };

  const updateRouteQuery = (next: { from?: string; to?: string; mode?: RoutePreference }) => {
    const params = new URLSearchParams(searchParams);
    params.set('from', next.from ?? originId);
    params.set('to', next.to ?? destinationId);
    params.set('mode', next.mode ?? preference);
    setSearchParams(params, { replace: true });
  };

  const startNewWalk = () => {
    if (!setupRoute || setupRoute.status !== 'ok') return;
    const session = createWalkSession({
      originNodeId: setupRoute.originNodeId,
      destinationNodeId: setupRoute.destinationNodeId,
      preference: setupRoute.preference,
      totalSteps: setupRoute.steps.length,
      language: toDirectionLanguage(locale),
      strideMeters: prefs.stepLengthMeters,
    });
    setSetupNotice(undefined);
    setLastHeard('');
    setVoiceNotice(null);
    setActiveSession(session);
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-xl p-6 text-sm text-ink-muted" role="status">
        <MessageText source="Loading walk companion…" />
      </div>
    );
  }

  if (activeSession && activeRoute && activeSession.status === 'arrived') {
    const summary = arrivalSummary(activeRoute, nodes, places);
    return (
      <WalkArrivalView
        summary={summary}
        isSaved={summary.place ? isSaved(summary.place.id) : false}
        onToggleSave={summary.place ? () => toggleSave(summary.place!.id) : undefined}
        onDone={() => {
          handleStop();
          navigate('/');
        }}
      />
    );
  }

  if (activeSession && activeRoute && currentStep) {
    const voiceState = !recognition.supported
      ? 'unsupported'
      : recognition.listening
        ? 'listening'
        : speaking
          ? 'speaking'
          : recognition.error
            ? 'error'
            : 'idle';

    return (
      <>
        <WalkActiveView
          session={activeSession}
          route={activeRoute}
          currentStep={currentStep}
          spokenText={spokenText}
          spokenLanguage={
            lastResult?.spokenLanguage
              ? getVoiceLanguage(lastResult.spokenLanguage).nativeName
              : undefined
          }
          landmarkLabel={stepLandmarkPrompt(currentStep, nodes)}
          voiceEnabled={voiceEnabled}
          voiceButtonState={voiceState}
          voiceSupported={recognition.supported}
          online={online}
          captionsOnly={voicePreferences.captionsOnly}
          autoSpeak={autoSpeakWalk}
          hapticsEnabled={voicePreferences.hapticsEnabled}
          keepScreenAwake={voicePreferences.keepScreenAwake}
          wakeLockActive={wakeLock.active}
          wakeLockSupported={wakeLock.supported}
          speechRate={voicePreferences.speechRate}
          lastHeard={lastHeard}
          voiceNotice={voiceNotice}
          phraseReported={phraseReported}
          nearingDecision={nearingDecision}
          timeoutStage={timeoutStage}
          showDisclosure={showDisclosure}
          stepCount={stepTracker.stepCount}
          motionSupported={stepTracker.motionSupported}
          motionEnabled={stepTracker.motionEnabled}
          calibrating={stepTracker.calibrating}
          calibrationSteps={stepTracker.calibrationSteps}
          calibrationTargetSteps={stepTracker.calibrationTargetSteps}
          nodes={nodes}
          onConfirmStep={handleConfirmStep}
          onRepeat={handleRepeat}
          onBack={handleBack}
          onOpenLost={() => {
            cancel();
            setLostOpen(true);
          }}
          onStop={handleStop}
          onMicToggle={handleMicToggle}
          onAcceptDisclosure={() => {
            try {
              localStorage.setItem('atlas.voice.disclosure.v1', 'accepted');
            } catch {
              // Storage optional.
            }
            setHasDisclosure(true);
            setShowDisclosure(false);
            recognition.start();
          }}
          onCancelDisclosure={() => setShowDisclosure(false)}
          onSubmitEditedHeard={(text) => applyVoiceCommand(text)}
          onReportWrongPhrase={() => {
            if (!lastHeard) return;
            recordWrongPhrase({
              transcript: lastHeard,
              normalized: lastNlu?.normalized ?? lastHeard.toLowerCase(),
              language: activeSession.language,
              intent: lastNlu?.intent ?? 'walk_command',
              confidence: lastNlu?.confidence ?? 0,
            });
            setPhraseReported(true);
            setVoiceNotice('Saved phrase report locally on this device.');
          }}
          onChangeLanguage={(language) =>
            setActiveSession((prev) => (prev ? setWalkLanguage(prev, language) : prev))
          }
          onToggleHandsFree={(enabled) =>
            setActiveSession((prev) => (prev ? setWalkHandsFree(prev, enabled) : prev))
          }
          onToggleCaptionsOnly={(enabled) => {
            if (enabled) cancel();
            updateVoicePreferences({ captionsOnly: enabled });
          }}
          onToggleAutoSpeak={(enabled) => setAutoSpeakWalk(enabled)}
          onToggleHaptics={(enabled) => updateVoicePreferences({ hapticsEnabled: enabled })}
          onToggleKeepAwake={(enabled) => updateVoicePreferences({ keepScreenAwake: enabled })}
          onChangeSpeechRate={(rate) =>
            updateVoicePreferences({
              speechRate: Math.max(0.7, Math.min(1.3, Math.round(rate * 100) / 100)),
            })
          }
          onManualStep={stepTracker.addManualStep}
          onAdjustStride={(stride) => {
            const clamped = Math.max(0.45, Math.min(1.1, Math.round(stride * 100) / 100));
            setStepLengthMeters(clamped);
            setActiveSession((prev) => (prev ? setWalkStride(prev, clamped) : prev));
          }}
          onToggleMotion={() => {
            if (stepTracker.motionEnabled) stepTracker.disableMotion();
            else void stepTracker.enableMotion();
          }}
          onStartCalibration={stepTracker.startCalibration}
          onFinishCalibration={stepTracker.finishCalibration}
          onCancelCalibration={stepTracker.cancelCalibration}
        />

        <WalkRecoverySheet
          open={lostOpen}
          nodes={nodes}
          referenceNodeId={activeSession.lastConfirmedNodeId ?? currentStep.fromNodeId}
          onClose={() => setLostOpen(false)}
          onSelectNode={handleRecoverySelect}
        />
      </>
    );
  }

  const resumeSummary = storedSession
    ? (() => {
        const dest = nodes.find((node) => node.id === storedSession.destinationNodeId);
        return {
          destinationLabel: dest?.label ?? storedSession.destinationNodeId,
          onResume: () => {
            const resumedRoute = computeRoute(
              nodes,
              edges,
              storedSession.originNodeId,
              storedSession.destinationNodeId,
              storedSession.preference
            );
            if (resumedRoute.status !== 'ok') {
              clearWalkSession();
              setStoredSession(null);
              setSetupNotice('The previous walk route is no longer available.');
              return;
            }
            setActiveSession(storedSession);
          },
        };
      })()
    : undefined;

  return (
    <WalkSetup
      nodes={nodes}
      route={setupRoute}
      originId={originId}
      destinationId={destinationId}
      preference={preference}
      hasCoveredEdges={hasCoveredEdges}
      voiceEnabled={voiceEnabled}
      resume={resumeSummary}
      notice={setupNotice}
      onChangeOrigin={(from) => updateRouteQuery({ from })}
      onChangeDestination={(to) => updateRouteQuery({ to })}
      onChangePreference={(mode) => updateRouteQuery({ mode })}
      onSwap={() => updateRouteQuery({ from: destinationId, to: originId })}
      onStart={startNewWalk}
      onClose={() => navigate('/')}
    />
  );
}
