import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { ErrorState } from '../../components/ui/States';
import { errorMessage } from '../../lib/api-client';
import { formatMoney } from '../wallet/format';
import { useAdminOverview } from './use-admin';

const amount = new Intl.NumberFormat('es-AR');

/** Cifras generales: actividad, plata y lo que necesita atención. */
export function OverviewSection() {
  const overview = useAdminOverview();
  if (overview.isError) {
    return (
      <ErrorState message={errorMessage(overview.error)} onRetry={() => void overview.refetch()} />
    );
  }
  const o = overview.data?.overview;
  const n = (value: number | undefined) => (value === undefined ? '—' : amount.format(value));

  return (
    <div className="space-y-10" aria-busy={overview.isPending}>
      {o && (o.openReports > 0 || o.unrecovered.purchases > 0) && (
        <ul className="space-y-2">
          {o.openReports > 0 && (
            <Attention to="?seccion=denuncias">
              {o.openReports === 1
                ? 'Hay 1 denuncia sin revisar.'
                : `Hay ${amount.format(o.openReports)} denuncias sin revisar.`}
            </Attention>
          )}
          {o.unrecovered.purchases > 0 && (
            <Attention to="?seccion=compras&revisar=sin-recuperar">
              {`${amount.format(o.unrecovered.coins)} coins de ${amount.format(o.unrecovered.purchases)} ${o.unrecovered.purchases === 1 ? 'devolución' : 'devoluciones'} no se pudieron recuperar (ya se habían gastado).`}
            </Attention>
          )}
        </ul>
      )}

      <section aria-labelledby="actividad" className="space-y-2">
        <h2 id="actividad" className="text-[1.35rem] display">
          Actividad
        </h2>
        <dl className="grid grid-cols-2 border-y border-line lg:grid-cols-4">
          <Figure label="Usuarios" value={n(o?.users)} />
          <Figure label="Fotógrafos" value={n(o?.creators)} />
          <Figure label="Fotos publicadas" value={n(o?.publishedImages)} />
          <Figure label="Desbloqueos" value={n(o?.unlocks)} />
        </dl>
      </section>

      <section aria-labelledby="plata" className="space-y-2">
        <h2 id="plata" className="text-[1.35rem] display">
          Coins y ventas
        </h2>
        <dl className="grid grid-cols-2 border-y border-line lg:grid-cols-4">
          <Figure
            label={o ? `Comisiones (${String(o.feePercent)} % hoy)` : 'Comisiones'}
            value={n(o?.feeCoins)}
            unit="coins"
          />
          <Figure label="En billeteras" value={n(o?.coinsInWallets)} unit="coins" />
          <Figure
            label="Sin recuperar"
            value={n(o?.unrecovered.coins)}
            unit="coins"
            danger={(o?.unrecovered.coins ?? 0) > 0}
          />
          <Figure
            label="Ventas de coins"
            value={
              !o ? (
                '—'
              ) : o.revenue.length === 0 ? (
                '0'
              ) : (
                <span className="flex flex-col">
                  {o.revenue.map((r) => (
                    <span key={r.currency}>{formatMoney(r.priceCents, r.currency)}</span>
                  ))}
                </span>
              )
            }
          />
        </dl>
        <p className="text-sm text-ink-soft">
          Ventas de coins: pagos acreditados por la pasarela, por moneda. Las comisiones se cobran
          en cada desbloqueo con el porcentaje vigente en ese momento.
        </p>
      </section>
    </div>
  );
}

function Attention({ to, children }: { to: string; children: ReactNode }) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-y border-danger bg-danger-soft px-3 py-2.5 text-sm font-medium text-danger">
      <span>{children}</span>
      <Link to={to} className="font-semibold underline">
        Revisar
      </Link>
    </li>
  );
}

function Figure({
  label,
  value,
  unit,
  danger = false,
}: {
  label: string;
  value: ReactNode;
  unit?: string;
  danger?: boolean;
}) {
  return (
    <div className="min-w-0 border-rule px-4 py-4 not-first:border-l max-lg:nth-3:border-l-0 max-lg:nth-[n+3]:border-t">
      <dt className="text-sm font-semibold text-ink-soft">{label}</dt>
      <dd className={`mt-1 flex items-baseline gap-1.5 ${danger ? 'text-danger' : ''}`}>
        <span className="text-4xl numeral sm:text-5xl">{value}</span>
        {unit && <span className="text-base font-semibold text-ink-soft">{unit}</span>}
      </dd>
    </div>
  );
}
