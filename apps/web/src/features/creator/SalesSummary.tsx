import type { ReactNode } from 'react';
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
        className="grid grid-cols-2 border-y-[3px] border-ink lg:grid-cols-4"
      >
        <Figure label="Ventas" value={s ? amount.format(s.salesCount) : '—'} />
        <Figure label="Ingresos" value={s ? amount.format(s.grossCoins) : '—'} unit="coins" />
        <Figure
          label={s ? `Comisión (${String(s.feePercent)} % hoy)` : 'Comisión'}
          value={s ? `−${amount.format(s.feeCoins)}` : '—'}
          unit="coins"
        />
        <Figure
          label="Ganancia neta"
          value={s ? amount.format(s.netCoins) : '—'}
          unit="coins"
          highlight
        />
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
  highlight = false,
}: {
  label: string;
  value: ReactNode;
  unit?: string;
  highlight?: boolean;
}) {
  return (
    <div
      className={`border-rule px-4 py-4 not-first:border-l-2 max-lg:nth-3:border-l-0 max-lg:nth-[n+3]:border-t-2 ${highlight ? 'bg-club text-white' : ''}`}
    >
      <dt className={`text-sm font-semibold ${highlight ? 'text-club-ink' : 'text-ink-soft'}`}>
        {label}
      </dt>
      <dd className="mt-1 flex items-baseline gap-1.5">
        <span className="text-5xl numeral">{value}</span>
        {unit && <span className="text-lg numeral uppercase">{unit}</span>}
      </dd>
    </div>
  );
}
