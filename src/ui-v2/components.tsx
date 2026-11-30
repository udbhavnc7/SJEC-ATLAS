import { useId, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { AlertTriangle, ArrowRight, Check, CircleHelp, MapPin, Mic, Pause, Search, WifiOff } from 'lucide-react';
import { cn } from '@/lib/utils';
import { UI_LANGUAGES, type UiLanguageCode } from './languages';
import { MessageText, useLocale } from '@/ui-v2/i18n';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
}

export function Button({ variant = 'secondary', className, type = 'button', ...props }: ButtonProps) {
  return <button {...props} type={type} className={cn('atlas-v2-button', className)} data-variant={variant} />;
}

type IconButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'aria-label'> & { 'aria-label': string };

export function IconButton({ 'aria-label': ariaLabel, className, type = 'button', ...props }: IconButtonProps) {
  const { translate } = useLocale();
  return (
    <button {...props} type={type} aria-label={translate(ariaLabel)} className={cn('atlas-v2-icon-button', className)}>
      {props.children}
    </button>
  );
}

export function Chip({
  children,
  selected = false,
  onClick,
  className,
}: {
  children: ReactNode;
  selected?: boolean;
  onClick?: () => void;
  className?: string;
}) {
  return (
    <button type="button" className={cn('atlas-v2-chip', className)} aria-pressed={selected} onClick={onClick}>
      {children}
    </button>
  );
}

export function SearchField({
  label,
  placeholder,
  value,
  onChange,
  onVoiceRequest,
  onSubmit,
}: {
  label: string;
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
  onVoiceRequest?: () => void;
  onSubmit?: () => void;
}) {
  const id = useId();
  const { translate } = useLocale();
  return (
    <div className="atlas-v2-field">
      <label htmlFor={id}>{translate(label)}</label>
      <form
        className="atlas-v2-field-row"
        onSubmit={(event) => {
          event.preventDefault();
          onSubmit?.();
        }}
      >
        <input
          id={id}
          className="atlas-v2-input"
          type="search"
          value={value}
          placeholder={translate(placeholder)}
          onChange={(event) => onChange(event.currentTarget.value)}
        />
        <IconButton aria-label="Use voice search" onClick={onVoiceRequest} disabled={!onVoiceRequest}>
          <Mic aria-hidden="true" size={18} />
        </IconButton>
        {onSubmit && (
          <button className="atlas-v2-icon-button" type="submit" aria-label="Search">
            <Search aria-hidden="true" size={18} />
          </button>
        )}
      </form>
    </div>
  );
}

export type VerificationState = 'verified' | 'needs-review' | 'unverified' | 'unavailable';

const verification = {
  verified: { label: 'Verified', tone: 'success', icon: Check },
  'needs-review': { label: 'Needs review', tone: 'warning', icon: AlertTriangle },
  unverified: { label: 'Unverified', tone: 'neutral', icon: CircleHelp },
  unavailable: { label: 'Temporarily unavailable', tone: 'danger', icon: Pause },
} as const;

export function VerificationBadge({ status }: { status: VerificationState }) {
  const { translate } = useLocale();
  const item = verification[status];
  const Icon = item.icon;
  return (
    <span className="atlas-v2-badge" data-tone={item.tone}>
      <Icon aria-hidden="true" size={14} />
      {translate(item.label)}
    </span>
  );
}

export function PlaceCard({
  name,
  category,
  location,
  status,
  onNavigate,
}: {
  name: string;
  category: string;
  location: string;
  status: VerificationState;
  onNavigate?: () => void;
}) {
  return (
    <article className="atlas-v2-card">
      <div className="atlas-v2__row">
        <MapPin aria-hidden="true" size={18} />
        <p className="atlas-v2__caption">{category}</p>
      </div>
      <h3 className="atlas-v2-card__title">{name}</h3>
      <p className="atlas-v2-card__meta">{location}</p>
      <VerificationBadge status={status} />
      <Button variant="primary" onClick={onNavigate}><MessageText source={"View on map"} afterSpace /><ArrowRight aria-hidden="true" size={16} /></Button>
    </article>
  );
}

export function ResultRow({ title, detail, onSelect }: { title: string; detail: string; onSelect?: () => void }) {
  return (
    <button className="atlas-v2-result-row" type="button" onClick={onSelect}>
      <span className="atlas-v2__stack">
        <strong>{title}</strong>
        <span className="atlas-v2__caption">{detail}</span>
      </span>
      <ArrowRight aria-hidden="true" size={18} />
    </button>
  );
}

export function DepartmentCard({ name, detail, status }: { name: string; detail: string; status: VerificationState }) {
  return (
    <article className="atlas-v2-card">
      <h3 className="atlas-v2-card__title">{name}</h3>
      <p className="atlas-v2-card__meta">{detail}</p>
      <VerificationBadge status={status} />
    </article>
  );
}

export function MenuItemRow({ name, description, priceLabel }: { name: string; description: string; priceLabel?: string }) {
  return (
    <div className="atlas-v2-result-row">
      <span className="atlas-v2__stack">
        <strong>{name}</strong>
        <span className="atlas-v2__caption">{description}</span>
      </span>
      {priceLabel && <span className="atlas-v2__caption">{priceLabel}</span>}
    </div>
  );
}

export function FloorSwitcher({
  floors,
  selected,
  onSelect,
}: {
  floors: readonly string[];
  selected: string;
  onSelect: (floor: string) => void;
}) {
  const { translate } = useLocale();
  return (
    <div className="atlas-v2__row" role="group" aria-label={translate('Building floors')}>
      {floors.map((floor) => (
        <Chip key={floor} selected={selected === floor} onClick={() => onSelect(floor)}>{floor}</Chip>
      ))}
    </div>
  );
}

export function RouteSummary({ origin, destination, summary }: { origin: string; destination: string; summary: string }) {
  const { translate } = useLocale();
  return (
    <section className="atlas-v2-card" aria-label={translate('Route summary')}>
      <div className="atlas-v2__row"><strong>{origin}</strong><ArrowRight aria-hidden="true" size={16} /><strong>{destination}</strong></div>
      <p className="atlas-v2-card__meta">{summary}</p>
    </section>
  );
}

export function InstructionCard({ instruction, nextStep }: { instruction: string; nextStep?: string }) {
  const { translate } = useLocale();
  return (
    <article className="atlas-v2-card" aria-label={translate('Route instruction preview')}>
      <p className="atlas-v2__eyebrow"><MessageText source={"Next step"} /></p>
      <p className="atlas-v2__copy">{instruction}</p>
      {nextStep && <p className="atlas-v2__caption"><MessageText source={"Then:"} afterSpace />{nextStep}</p>}
    </article>
  );
}

export type VoicePreviewState = 'idle' | 'listening' | 'thinking' | 'speaking' | 'error';

export function VoiceButton({ state = 'idle', onClick }: { state?: VoicePreviewState; onClick?: () => void }) {
  const { translate } = useLocale();
  const labels: Record<VoicePreviewState, string> = {
    idle: 'Voice preview, idle',
    listening: 'Voice preview, listening',
    thinking: 'Voice preview, thinking',
    speaking: 'Voice preview, speaking',
    error: 'Voice preview, error',
  };
  return (
    <Button variant={state === 'error' ? 'danger' : 'primary'} aria-label={translate(labels[state])} onClick={onClick} data-state={state}>
      <Mic aria-hidden="true" size={18} /> {translate(labels[state])}
    </Button>
  );
}

export function Toast({ message, onDismiss }: { message: string; onDismiss?: () => void }) {
  const { translate } = useLocale();
  return (
    <div className="atlas-v2-notice" role="status" aria-live="polite">
      <Check aria-hidden="true" size={18} />
      <span className="atlas-v2__copy">{translate(message)}</span>
      {onDismiss && <IconButton aria-label="Dismiss notification" onClick={onDismiss}><span aria-hidden="true">×</span></IconButton>}
    </div>
  );
}

export function Skeleton({ label = 'Loading preview' }: { label?: string }) {
  const { translate } = useLocale();
  return <div className="atlas-v2-skeleton" role="status" aria-label={translate(label)} />;
}

export function EmptyState({ title, description, action }: { title: string; description: string; action?: ReactNode }) {
  const { translate } = useLocale();
  return (
    <section className="atlas-v2-card" aria-label={translate(title)}>
      <CircleHelp aria-hidden="true" size={22} />
      <h3 className="atlas-v2-card__title">{translate(title)}</h3>
      <p className="atlas-v2-card__meta">{translate(description)}</p>
      {action}
    </section>
  );
}

export function ErrorState({ title, description, action }: { title: string; description: string; action?: ReactNode }) {
  const { translate } = useLocale();
  return (
    <section className="atlas-v2-notice" role="alert">
      <AlertTriangle aria-hidden="true" size={20} />
      <div className="atlas-v2__stack"><strong>{translate(title)}</strong><p className="atlas-v2__copy">{translate(description)}</p>{action}</div>
    </section>
  );
}

export function OfflineBanner({ message }: { message: string }) {
  const { translate } = useLocale();
  return (
    <div className="atlas-v2-notice" role="status">
      <WifiOff aria-hidden="true" size={18} />
      <span className="atlas-v2__copy">{translate(message)}</span>
    </div>
  );
}

export function LanguagePicker({ value, onChange }: { value: UiLanguageCode; onChange: (code: UiLanguageCode) => void }) {
  const id = useId();
  return (
    <div className="atlas-v2-field">
      <label htmlFor={id}><MessageText source={"Preview language"} /></label>
      <select id={id} className="atlas-v2-select" value={value} onChange={(event) => onChange(event.currentTarget.value as UiLanguageCode)}>
        {UI_LANGUAGES.map((language) => <option key={language.code} value={language.code}>{language.nativeName}</option>)}
      </select>
    </div>
  );
}

export type BottomSheetSnap = 'peek' | 'half' | 'full';

function nextSnap(snap: BottomSheetSnap): BottomSheetSnap {
  if (snap === 'peek') return 'half';
  if (snap === 'half') return 'full';
  return 'peek';
}

function previousSnap(snap: BottomSheetSnap): BottomSheetSnap {
  if (snap === 'full') return 'half';
  if (snap === 'half') return 'peek';
  return 'peek';
}

export function BottomSheet({
  title,
  snap = 'peek',
  onSnapChange,
  children,
}: {
  title: string;
  snap?: BottomSheetSnap;
  onSnapChange?: (snap: BottomSheetSnap) => void;
  children: ReactNode;
}) {
  const id = useId();
  const { translate } = useLocale();
  const [internalSnap, setInternalSnap] = useState(snap);
  const pointerStartY = useRef<number | null>(null);
  const movedByPointer = useRef(false);
  const currentSnap = onSnapChange ? snap : internalSnap;
  const changeSnap = (next: BottomSheetSnap) => {
    if (onSnapChange) onSnapChange(next);
    else setInternalSnap(next);
  };
  return (
    <section className="atlas-v2-sheet" data-snap={currentSnap} aria-labelledby={id}>
      <button
        className="atlas-v2-sheet__handle-button"
        type="button"
        aria-label={translate('Change sheet height, currently {snap}', { snap: translate(currentSnap) })}
        aria-expanded={currentSnap !== 'peek'}
        onPointerDown={(event) => {
          pointerStartY.current = event.clientY;
          movedByPointer.current = false;
          if (Number.isFinite(event.pointerId) && typeof event.currentTarget.setPointerCapture === 'function') {
            event.currentTarget.setPointerCapture(event.pointerId);
          }
        }}
        onPointerUp={(event) => {
          if (pointerStartY.current === null) return;
          const delta = event.clientY - pointerStartY.current;
          pointerStartY.current = null;
          if (Math.abs(delta) < 20) return;
          movedByPointer.current = true;
          changeSnap(delta < 0 ? nextSnap(currentSnap) : previousSnap(currentSnap));
        }}
        onClick={() => {
          if (movedByPointer.current) {
            movedByPointer.current = false;
            return;
          }
          changeSnap(nextSnap(currentSnap));
        }}
        onKeyDown={(event) => {
          if (event.key === 'ArrowUp') {
            event.preventDefault();
            changeSnap(currentSnap === 'peek' ? 'half' : 'full');
          }
          if (event.key === 'ArrowDown') {
            event.preventDefault();
            changeSnap(currentSnap === 'full' ? 'half' : 'peek');
          }
        }}
      >
        <span className="atlas-v2-sheet__handle" aria-hidden="true" />
      </button>
      <h3 id={id} className="atlas-v2__section-title">{translate(title)}</h3>
      {children}
    </section>
  );
}

export function ContactActions({
  approved = false,
  phone,
  email,
}: {
  approved?: boolean;
  phone?: string;
  email?: string;
}) {
  const { translate } = useLocale();
  if (!approved || (!phone && !email)) return null;
  return (
    <div className="atlas-v2__actions" role="group" aria-label={translate('Contact options')}>
      {phone && <a className="atlas-v2-button" href={`tel:${phone}`}><MessageText source={"Call"} /></a>}
      {email && <a className="atlas-v2-button" href={`mailto:${email}`}><MessageText source={"Email"} /></a>}
    </div>
  );
}
