import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { strings } from '@/content';
import { useMidiInput } from '@/io';
import {
  ArrowRightIcon,
  Badge,
  Card,
  CardDescription,
  CardTitle,
  EarIcon,
  KeyboardShortcutHint,
  PianoKeysIcon,
  PlugIcon,
  Toast,
} from '@/ui';
import { cn } from '@/ui/cn';

function getTimeGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return strings.home.greetingMorning;
  if (hour < 18) return strings.home.greetingAfternoon;
  return strings.home.greetingEvening;
}

const HOME_SHORTCUTS = [
  { keys: strings.shortcuts.keys.enter, label: strings.common.start },
  { keys: strings.shortcuts.keys.space, label: strings.shortcuts.replay },
  { keys: strings.shortcuts.keys.digits, label: strings.shortcuts.degrees },
  { keys: strings.shortcuts.keys.hint, label: strings.shortcuts.hintAction },
  { keys: strings.shortcuts.keys.esc, label: strings.shortcuts.stop },
] as const;

export function HomePage() {
  const midi = useMidiInput({ trackNotes: false });
  const greeting = useMemo(() => getTimeGreeting(), []);
  const midiConnected = midi.status === 'ready' && midi.inputs.length > 0;

  const cards = [
    {
      to: '/drill',
      title: strings.drill.title,
      description: strings.drill.subtitle,
      cta: strings.common.start,
      badge: strings.activities.chordDrill,
      icon: <PianoKeysIcon size={24} />,
      accent: 'bg-primary-soft text-primary-text border-primary-border',
    },
    {
      to: '/ear',
      title: strings.ear.title,
      description: strings.ear.subtitle,
      cta: strings.common.start,
      badge: strings.activities.earDegree,
      icon: <EarIcon size={24} />,
      accent: 'bg-active-soft text-active-text border-active-border',
    },
    {
      to: '/device',
      title: strings.device.title,
      description: strings.device.subtitle,
      cta: strings.home.checkDevice,
      badge: midiConnected ? strings.status.correct : strings.device.midiSection,
      icon: <PlugIcon size={24} />,
      accent: midiConnected
        ? 'bg-correct-soft text-correct-text border-correct-border'
        : 'bg-hint-soft text-hint-text border-hint-border',
    },
  ] as const;

  return (
    <div className="flex flex-col gap-8">
      {/* Lời chào */}
      <header className="flex flex-col gap-2">
        <p className="text-ui-sm font-mono uppercase tracking-wider text-primary-text">
          {strings.app.name} · {strings.app.tagline}
        </p>
        <h1 className="font-display text-heading font-bold tracking-tight text-fg sm:text-4xl">
          {greeting}
        </h1>
        <p className="max-w-2xl text-body text-fg-muted">{strings.home.title}</p>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <Link
            className="inline-flex min-h-11 items-center rounded-md bg-primary px-4 font-semibold text-primary-fg"
            to="/today"
          >
            {strings.today.title}
          </Link>
          <Link className="py-2 text-primary-text underline" to="/melody">
            {strings.melody.title}
          </Link>
          <Link className="py-2 text-primary-text underline" to="/lessons">
            {strings.nav.lessons}
          </Link>
          <Link className="py-2 text-primary-text underline" to="/checkpoint">
            {strings.checkpoint.title}
          </Link>
          <Link className="py-2 text-primary-text underline" to="/protocol">
            {strings.protocol.title}
          </Link>
          <Link className="py-2 text-primary-text underline" to="/settings">
            {strings.nav.settings}
          </Link>
        </div>
      </header>

      {/* Cảnh báo thiết bị MIDI nếu chưa kết nối */}
      {!midiConnected && (
        <Toast
          variant="hint"
          title={strings.home.deviceWarning}
          action={
            <Link
              to="/device"
              className={cn(
                'inline-flex min-h-10 items-center gap-2 rounded-md border border-border-strong bg-surface px-3.5 py-2 text-ui-sm font-medium text-fg',
                'hover:bg-surface-elevated transition-colors duration-fast',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-bg',
              )}
            >
              <span>{strings.home.checkDevice}</span>
              <ArrowRightIcon size={16} />
            </Link>
          }
        />
      )}

      {/* 3 thẻ chính: Chord Drill / Nghe bậc / Thiết bị */}
      <section aria-label={strings.home.title} className="grid grid-cols-1 gap-5 md:grid-cols-3">
        {cards.map((card) => (
          <Link
            key={card.to}
            to={card.to}
            className="group block rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-bg"
          >
            <Card
              variant="interactive"
              padding="md"
              className="flex h-full flex-col justify-between gap-6"
            >
              <div className="flex flex-col gap-4">
                <div className="flex items-center justify-between gap-3">
                  <span
                    className={cn(
                      'inline-flex h-12 w-12 items-center justify-center rounded-lg border',
                      card.accent,
                    )}
                  >
                    {card.icon}
                  </span>
                  <Badge variant="neutral" size="sm">
                    {card.badge}
                  </Badge>
                </div>

                <div>
                  <CardTitle as="h2" className="text-2xl">
                    {card.title}
                  </CardTitle>
                  <CardDescription className="mt-2 text-base leading-relaxed">
                    {card.description}
                  </CardDescription>
                </div>
              </div>

              <div className="flex items-center justify-between border-t border-border pt-4 text-ui-sm font-semibold text-primary-text">
                <span>{card.cta}</span>
                <ArrowRightIcon
                  size={18}
                  className="transition-transform duration-fast group-hover:translate-x-0.5"
                />
              </div>
            </Card>
          </Link>
        ))}
      </section>

      {/* Phím tắt toàn app */}
      <section aria-label={strings.shortcuts.title} className="flex flex-col gap-3">
        <h2 className="font-display text-lg font-semibold text-fg">{strings.shortcuts.title}</h2>
        <KeyboardShortcutHint items={HOME_SHORTCUTS} />
      </section>
    </div>
  );
}
