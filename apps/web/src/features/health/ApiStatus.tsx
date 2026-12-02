import { useHealth } from './use-health';

export function ApiStatus() {
  const { data, isPending, isError } = useHealth();

  if (isPending) return <StatusRow label="API" value="comprobando…" tone="neutral" />;
  if (isError) return <StatusRow label="API" value="sin conexión" tone="bad" />;

  return (
    <div className="space-y-2">
      <StatusRow label="API" value="conectada" tone="good" />
      <StatusRow
        label="Base de datos"
        value={data.database === 'up' ? 'conectada' : 'caída'}
        tone={data.database === 'up' ? 'good' : 'bad'}
      />
    </div>
  );
}

const TONE_CLASSES = {
  good: 'bg-emerald-500',
  bad: 'bg-red-500',
  neutral: 'bg-neutral-400',
} as const;

interface StatusRowProps {
  label: string;
  value: string;
  tone: keyof typeof TONE_CLASSES;
}

function StatusRow({ label, value, tone }: StatusRowProps) {
  return (
    <p className="flex items-center gap-2 rounded-lg bg-white px-4 py-3 shadow-sm">
      <span aria-hidden className={`size-2.5 rounded-full ${TONE_CLASSES[tone]}`} />
      <span className="font-medium">{label}:</span>
      <span>{value}</span>
    </p>
  );
}
