import { CountUp } from '../../components/motion/CountUp';
import { ErrorState } from '../../components/ui/States';
import { errorMessage } from '../../lib/api-client';
import { formatPrice } from '../../lib/money';
import { useCreatorStats } from '../images/use-images';

const amount = new Intl.NumberFormat('es-AR');

/** Planilla de ventas: fotos vendidas, pedidos y lo cobrado (total y últimos 30 días). */
export function SalesSummary() {
  const stats = useCreatorStats();

  if (stats.isError) {
    return <ErrorState message={errorMessage(stats.error)} onRetry={() => void stats.refetch()} />;
  }
  const s = stats.data?.stats;
  // Las cifras de plata cuentan en pesos enteros (la animación no muestra centavos sueltos).
  const money = (cents: number) => formatPrice(Math.round(cents / 100) * 100, s?.currency);

  return (
    <section aria-labelledby="ventas" className="space-y-2">
      <h2 id="ventas" className="sr-only">
        Ventas
      </h2>
      <dl
        aria-busy={stats.isPending}
        className="grid grid-cols-2 border-y border-line lg:grid-cols-4"
      >
        <Figure label="Fotos vendidas" value={s?.salesCount} format={(n) => amount.format(n)} />
        <Figure label="Pedidos pagados" value={s?.ordersCount} format={(n) => amount.format(n)} />
        <Figure label="Últimos 30 días" value={s?.last30DaysCents} format={money} />
        <Figure label="Cobrado en total" value={s?.revenueCents} format={money} highlight />
      </dl>
      <p className="text-sm text-ink-soft">
        Lo cobrado ya tiene aplicados los descuentos por cantidad. Mercado Pago te transfiere cada
        pago según los plazos de tu cuenta; los pedidos devueltos no se cuentan.
      </p>
    </section>
  );
}

function Figure({
  label,
  value,
  format,
  highlight = false,
}: {
  label: string;
  /** undefined mientras carga. */
  value: number | undefined;
  format: (n: number) => string;
  highlight?: boolean;
}) {
  return (
    <div
      className={`min-w-0 border-rule px-4 py-4 not-first:border-l max-lg:nth-3:border-l-0 max-lg:nth-[n+3]:border-t ${highlight ? 'bg-paper-raised shadow-[inset_0_-2px_0_var(--color-ink)]' : ''}`}
    >
      <dt className={`text-sm font-semibold ${highlight ? 'text-ink' : 'text-ink-soft'}`}>
        {label}
      </dt>
      <dd className="mt-1">
        {value === undefined ? (
          <span className="text-4xl numeral sm:text-5xl">—</span>
        ) : (
          <CountUp
            id={`ventas-${label}`}
            value={value}
            format={format}
            className="block truncate text-[clamp(1.75rem,4vw,3rem)] numeral"
          />
        )}
      </dd>
    </div>
  );
}
