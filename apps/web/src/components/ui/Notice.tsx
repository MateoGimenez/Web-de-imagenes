import { CircleAlert, CircleCheck, Info } from 'lucide-react';
import type { ReactNode } from 'react';

type Tone = 'error' | 'success' | 'info';

const TONES: Record<Tone, { box: string; icon: ReactNode }> = {
  error: {
    box: 'bg-danger-soft text-danger border-danger',
    icon: <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />,
  },
  success: {
    box: 'bg-ok-soft text-ok border-ok',
    icon: <CircleCheck aria-hidden className="mt-0.5 size-4 shrink-0" />,
  },
  info: {
    box: 'bg-club-soft text-club-deep border-club',
    icon: <Info aria-hidden className="mt-0.5 size-4 shrink-0" />,
  },
};

/** Mensaje en línea (errores de formulario, confirmaciones). */
export function Notice({ tone, children }: { tone: Tone; children: ReactNode }) {
  const { box, icon } = TONES[tone];
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={`flex gap-2 border-y-2 px-3 py-2.5 text-sm font-medium ${box}`}
    >
      {icon}
      <div className="min-w-0 [&_a]:font-semibold [&_a]:underline">{children}</div>
    </div>
  );
}
