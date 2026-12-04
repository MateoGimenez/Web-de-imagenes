import type { CoinPurchase, TransferDetails } from '@app/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Copy, MessageCircle } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { useParams } from 'react-router';
import { buttonClasses } from '../components/ui/button-styles';
import { Notice } from '../components/ui/Notice';
import { Spinner } from '../components/ui/Spinner';
import { ErrorState, Loading } from '../components/ui/States';
import { useMe } from '../features/auth/use-auth';
import { AfterPaymentLinks, PurchaseReceipt } from '../features/payments/PurchaseReceipt';
import { purchaseCode } from '../features/payments/purchase-code';
import { useSite, whatsappLink } from '../features/site/use-site';
import { formatCoins, formatMoney } from '../features/wallet/format';
import { walletApi } from '../features/wallet/wallet-api';
import { ApiError, errorMessage } from '../lib/api-client';
import { NotFoundPage } from './NotFoundPage';

/** Mientras está pendiente se consulta cada 15 s: el fotógrafo aprueba a mano. */
const POLL_MS = 15_000;

/**
 * "Checkout" por transferencia: los datos bancarios, el monto exacto y el código de la compra.
 * Las coins se acreditan cuando el fotógrafo ve la transferencia y la aprueba en su panel;
 * esta página se actualiza sola cuando eso pasa.
 */
export function TransferCheckoutPage() {
  const { purchaseId = '' } = useParams();
  const queryClient = useQueryClient();
  const site = useSite();
  const purchase = useQuery({
    queryKey: ['wallet', 'purchases', purchaseId, 'transfer'],
    queryFn: async () => {
      const result = await walletApi.purchase(purchaseId);
      if (result.purchase.status !== 'PENDING') {
        await queryClient.invalidateQueries({ queryKey: ['wallet', 'balance'] });
      }
      return result;
    },
    refetchInterval: (q) => (q.state.data?.purchase.status === 'PENDING' ? POLL_MS : false),
  });

  if (purchase.isPending || site.isPending) return <Loading />;
  if (purchase.error instanceof ApiError && purchase.error.status === 404) return <NotFoundPage />;
  if (purchase.isError) {
    return (
      <ErrorState message={errorMessage(purchase.error)} onRetry={() => void purchase.refetch()} />
    );
  }

  const current = purchase.data.purchase;
  const title =
    current.status === 'PAID'
      ? 'Coins acreditadas'
      : current.status === 'PENDING'
        ? 'Transferí para cargar tus coins'
        : 'Esta carga no se completó';

  return (
    <PurchaseReceipt purchase={current} title={title}>
      <title>{title}</title>
      {current.status === 'PAID' && (
        <>
          <Notice tone="success">
            Recibimos tu transferencia: se acreditaron {formatCoins(current.coins)} en tu billetera.
          </Notice>
          <AfterPaymentLinks paid />
        </>
      )}
      {(current.status === 'FAILED' || current.status === 'REFUNDED') && (
        <>
          <Notice tone="error">
            No pudimos confirmar esta transferencia. Si ya transferiste, escribinos por WhatsApp con
            el código {purchaseCode(current.id)} y lo revisamos.
          </Notice>
          <WhatsAppNotice purchase={current} number={site.data?.whatsappNumber ?? null} />
          <AfterPaymentLinks paid={false} />
        </>
      )}
      {current.status === 'PENDING' && (
        <PendingTransfer
          purchase={current}
          transfer={site.data?.transfer ?? null}
          whatsappNumber={site.data?.whatsappNumber ?? null}
        />
      )}
    </PurchaseReceipt>
  );
}

function PendingTransfer({
  purchase,
  transfer,
  whatsappNumber,
}: {
  purchase: CoinPurchase;
  transfer: TransferDetails | null;
  whatsappNumber: string | null;
}) {
  const amount = formatMoney(purchase.priceCents, purchase.currency);
  const code = purchaseCode(purchase.id);

  if (!transfer) {
    return (
      <Notice tone="error">
        Los datos para transferir no están configurados. Escribinos y te los pasamos.
      </Notice>
    );
  }

  return (
    <>
      <ol className="space-y-3 text-ink-soft">
        <Step n={1}>
          Transferí <strong className="font-semibold text-ink">exactamente {amount}</strong> a esta
          cuenta.
        </Step>
        <Step n={2}>
          En el concepto o motivo poné el código{' '}
          <strong className="border-b-2 border-ink font-bold text-ink tabular-nums">{code}</strong>.
        </Step>
        <Step n={3}>
          Cuando el fotógrafo vea la transferencia, las coins aparecen solas en tu billetera.
        </Step>
      </ol>

      <dl className="divide-y divide-rule border-y border-line">
        <CopyRow label="Monto" value={amount} copyValue={String(purchase.priceCents / 100)} />
        {transfer.alias && <CopyRow label="Alias" value={transfer.alias} />}
        {transfer.cbu && <CopyRow label="CBU / CVU" value={transfer.cbu} />}
        {transfer.holder && <CopyRow label="Titular" value={transfer.holder} />}
        {transfer.bank && <CopyRow label="Banco" value={transfer.bank} />}
        {transfer.cuit && <CopyRow label="CUIT" value={transfer.cuit} />}
        <CopyRow label="Código de la compra" value={code} strong />
      </dl>

      <WhatsAppNotice purchase={purchase} number={whatsappNumber} />

      <p
        role="status"
        className="flex items-start gap-3 border-t border-rule pt-5 text-sm leading-relaxed text-ink-soft"
      >
        <Spinner className="mt-0.5 size-4 shrink-0" />
        <span>
          <span className="font-semibold text-ink">Esperando la confirmación.</span> Esta página se
          actualiza sola; si la cerrás, las coins se acreditan igual.
        </span>
      </p>
    </>
  );
}

function WhatsAppNotice({ purchase, number }: { purchase: CoinPurchase; number: string | null }) {
  const me = useMe().data?.user;
  if (!number) return null;
  const message =
    `Hola! Transferí ${formatMoney(purchase.priceCents, purchase.currency)} para cargar ` +
    `${formatCoins(purchase.coins)}. Código: ${purchaseCode(purchase.id)}` +
    (me ? `. Mi cuenta: ${me.email}` : '');
  return (
    <a
      href={whatsappLink(number, message)}
      target="_blank"
      rel="noreferrer"
      className={buttonClasses('primary', 'lg', 'w-full')}
    >
      <MessageCircle aria-hidden className="size-5" />
      Avisar por WhatsApp que transferí
    </a>
  );
}

/** Dato con botón para copiarlo (alias, CBU, monto…). */
function CopyRow({
  label,
  value,
  copyValue,
  strong = false,
}: {
  label: string;
  value: string;
  copyValue?: string;
  /** El dato que más importa (el código): más grande. */
  strong?: boolean;
}) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(copyValue ?? value);
      setCopied(true);
      setTimeout(() => {
        setCopied(false);
      }, 1800);
    } catch {
      // Sin permiso para el portapapeles: el dato igual se ve y se puede seleccionar.
    }
  }
  return (
    <div className="flex items-center justify-between gap-4 py-3">
      <div className="min-w-0">
        <dt className="label-caps text-ink-muted">{label}</dt>
        <dd
          className={`mt-1 [overflow-wrap:anywhere] select-all ${strong ? 'text-2xl numeral' : 'font-semibold tabular-nums'}`}
        >
          {value}
        </dd>
      </div>
      <button
        type="button"
        onClick={() => void copy()}
        className="grid size-10 shrink-0 place-items-center border border-transparent text-ink-soft hover:border-line hover:bg-paper hover:text-ink"
      >
        {copied ? (
          <Check aria-hidden className="size-5 text-ok" />
        ) : (
          <Copy aria-hidden className="size-5" />
        )}
        <span className="sr-only">{copied ? `${label} copiado` : `Copiar ${label}`}</span>
      </button>
      <span aria-live="polite" className="sr-only">
        {copied ? `${label} copiado` : ''}
      </span>
    </div>
  );
}

/** Paso numerado: el número en su columna, como las cartelas de una lista de obras. */
function Step({ n, children }: { n: number; children: ReactNode }) {
  return (
    <li className="grid grid-cols-[1.5rem_minmax(0,1fr)] gap-2">
      <span className="font-semibold text-ink tabular-nums">{n}.</span>
      <span>{children}</span>
    </li>
  );
}
