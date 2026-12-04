import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { ErrorState } from '../../components/ui/States';
import { errorMessage } from '../../lib/api-client';
import { formatPrice } from '../../lib/money';
import { useAdminOverview } from './use-admin';

const amount = new Intl.NumberFormat('es-AR');

/** Cifras generales: actividad, ventas y lo que necesita atención. */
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
      {o && o.openReports > 0 && (
        <ul className="space-y-2">
          <Attention to="?seccion=denuncias">
            {o.openReports === 1
              ? 'Hay 1 denuncia sin revisar.'
              : `Hay ${amount.format(o.openReports)} denuncias sin revisar.`}
          </Attention>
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
          <Figure label="Fotos vendidas" value={n(o?.unlocks)} />
        </dl>
      </section>

      <section aria-labelledby="ventas-admin" className="space-y-2">
        <h2 id="ventas-admin" className="text-[1.35rem] display">
          Ventas
        </h2>
        <dl className="grid grid-cols-2 border-y border-line lg:grid-cols-3">
          <Figure
            label="Cobrado"
            value={o ? formatPrice(o.revenueCents, o.currency) : '—'}
            to="?seccion=pedidos&estado=PAID"
          />
          <Figure
            label="Pedidos pagados"
            value={n(o?.paidOrders)}
            to="?seccion=pedidos&estado=PAID"
          />
          <Figure
            label="Devueltos"
            value={n(o?.refundedOrders)}
            to="?seccion=pedidos&estado=REFUNDED"
            danger={(o?.refundedOrders ?? 0) > 0}
          />
        </dl>
        <p className="text-sm text-ink-soft">
          Cobrado: pagos aprobados por Mercado Pago, ya con los descuentos por cantidad. Devueltos:
          pedidos con devolución o contracargo (las fotos se quitaron de la cuenta del comprador).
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
  to,
  danger = false,
}: {
  label: string;
  value: ReactNode;
  /** Planilla con el detalle de la cifra. */
  to?: string;
  danger?: boolean;
}) {
  return (
    <div className="min-w-0 border-rule px-4 py-4 not-first:border-l max-lg:nth-3:border-l-0 max-lg:nth-[n+3]:border-t">
      <dt className="text-sm font-semibold text-ink-soft">
        {to ? (
          <Link to={to} className="underline-offset-4 hover:text-ink hover:underline">
            {label}
          </Link>
        ) : (
          label
        )}
      </dt>
      <dd className={`mt-1 ${danger ? 'text-danger' : ''}`}>
        <span className="block truncate text-[clamp(1.75rem,4vw,3rem)] numeral">{value}</span>
      </dd>
    </div>
  );
}
