import { CountUp } from '../../components/motion/CountUp';
import { ErrorState } from '../../components/ui/States';
import { errorMessage } from '../../lib/api-client';
import { useCreatorStats } from '../images/use-images';

const amount = new Intl.NumberFormat('es-AR');

/** Planilla de ventas: cantidad, bruto, comisión y neto (en coins enteras). */
export function SalesSummary() {
  const stats = useCreatorStats();

  if (stats.isError) {
    return <ErrorState message={errorMessage(stats.error)} onRetry={() => void stats.refetch()} />;
  }
  const s = stats.data?.stats;

  return (
    <section aria-labelledby="ventas" className="space-y-2">
      <h2 id="ventas" className="sr-only">
        Ventas
      </h2>
      <dl
        aria-busy={stats.isPending}
        className="grid grid-cols-2 border-y border-line lg:grid-cols-4"
      >
        <Figure label="Ventas" value={s?.salesCount} />
        <Figure label="Ingresos" value={s?.grossCoins} unit="coins" />
        <Figure
          label={s ? `Comisión (${String(s.feePercent)} % hoy)` : 'Comisión'}
          value={s?.feeCoins}
          negative
          unit="coins"
        />
        <Figure label="Ganancia neta" value={s?.netCoins} unit="coins" highlight />
      </dl>
      <p className="text-sm text-ink-soft">
        La comisión de la plataforma se descuenta en cada venta, con el porcentaje vigente en ese
        momento. La ganancia se suma a tu billetera.
      </p>
    </section>
  );
}

function Figure({
  label,
  value,
  unit,
  negative = false,
  highlight = false,
}: {
  label: string;
  /** undefined mientras carga. */
  value: number | undefined;
  unit?: string;
  /** Se muestra con signo menos (la comisión). */
  negative?: boolean;
  highlight?: boolean;
}) {
  return (
    <div
      className={`border-rule px-4 py-4 not-first:border-l max-lg:nth-3:border-l-0 max-lg:nth-[n+3]:border-t ${highlight ? 'bg-paper-raised shadow-[inset_0_-2px_0_var(--color-ink)]' : ''}`}
    >
      <dt className={`text-sm font-semibold ${highlight ? 'text-ink' : 'text-ink-soft'}`}>
        {label}
      </dt>
      <dd className="mt-1 flex items-baseline gap-1.5">
        {value === undefined ? (
          <span className="text-5xl numeral">—</span>
        ) : (
          <CountUp
            id={`ventas-${label}`}
            value={value}
            // Sin signo menos para el 0: "−0" no significa nada.
            format={(n) => `${negative && n > 0 ? '−' : ''}${amount.format(n)}`}
            className="text-5xl numeral"
          />
        )}
        {unit && <span className="text-base font-semibold text-ink-soft">{unit}</span>}
      </dd>
    </div>
  );
}
