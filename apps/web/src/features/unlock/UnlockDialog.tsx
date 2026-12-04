import type { PublicImage } from '@app/shared';
import type { ReactNode } from 'react';
import { useState } from 'react';
import { Button, ButtonLink } from '../../components/ui/Button';
import { Dialog } from '../../components/ui/Dialog';
import { Notice } from '../../components/ui/Notice';
import { ErrorState, Loading } from '../../components/ui/States';
import { PriceTicket } from '../../components/ui/Ticket';
import { ApiError, errorMessage } from '../../lib/api-client';
import { photoPath, saveReturnTo } from '../../lib/return-to';
import { useMe, useResendVerification } from '../auth/use-auth';
import { formatPhotoNumber } from '../images/numbering';
import { formatCoins, formatMoney } from '../wallet/format';
import { useCoinPackages, useStartPurchase, useUnlockImage, useWallet } from '../wallet/use-wallet';
import { planUnlock, suggestPackages } from './unlock-plan';

export interface UnlockTarget {
  image: PublicImage;
  number: number | null;
}

interface UnlockDialogProps {
  target: UnlockTarget | null;
  onClose: () => void;
  onUnlocked: (imageId: string, balanceCoins: number, alreadyUnlocked: boolean) => void;
}

/**
 * Confirmación propia para gastar coins (reemplaza a window.confirm).
 * Si el saldo no alcanza, ofrece comprar coins y guarda la foto para volver después del pago.
 */
export function UnlockDialog({ target, onClose, onUnlocked }: UnlockDialogProps) {
  const title =
    target !== null && target.number !== null
      ? `Foto Nº ${formatPhotoNumber(target.number)}`
      : 'Desbloquear';
  return (
    <Dialog open={target !== null} onClose={onClose} title={title} size="md">
      {target && <UnlockBody key={target.image.id} target={target} onUnlocked={onUnlocked} />}
    </Dialog>
  );
}

function UnlockBody({
  target,
  onUnlocked,
}: {
  target: UnlockTarget;
  onUnlocked: UnlockDialogProps['onUnlocked'];
}) {
  const { image } = target;
  const me = useMe();
  const user = me.data?.user;
  const returnPath = photoPath(image.creatorHandle, image.id);

  return (
    <>
      <PhotoSummary image={image} />
      {me.isPending ? (
        <Loading />
      ) : !user ? (
        <SignInPrompt returnPath={returnPath} />
      ) : !user.emailVerified ? (
        <VerifyEmailPrompt />
      ) : (
        <Checkout image={image} returnPath={returnPath} onUnlocked={onUnlocked} />
      )}
    </>
  );
}

function PhotoSummary({ image }: { image: PublicImage }) {
  return (
    <div className="flex items-center gap-4">
      <img
        src={image.thumbUrl}
        alt=""
        className="aspect-[3/2] w-28 shrink-0 border border-line bg-paper-raised object-cover p-1 shadow-[0_8px_16px_-12px_oklch(0_0_0/0.45)]"
      />
      <div className="min-w-0">
        <p className="truncate font-semibold">{image.title}</p>
        <p className="text-sm text-ink-soft">de @{image.creatorHandle}</p>
      </div>
    </div>
  );
}

function SignInPrompt({ returnPath }: { returnPath: string }) {
  const next = encodeURIComponent(returnPath);
  return (
    <div className="space-y-4">
      <p>Para desbloquear fotos necesitás una cuenta. Después volvés directo a esta foto.</p>
      <div className="flex flex-wrap gap-3">
        <ButtonLink to={`/ingresar?next=${next}`}>Ingresar</ButtonLink>
        <ButtonLink to={`/registro?next=${next}`} variant="outline">
          Crear cuenta
        </ButtonLink>
      </div>
    </div>
  );
}

function VerifyEmailPrompt() {
  const resend = useResendVerification();
  return (
    <div className="space-y-4">
      <p>
        Confirmá tu email para comprar coins y desbloquear fotos. Te mandamos un enlace cuando
        creaste la cuenta.
      </p>
      {resend.isSuccess && <Notice tone="success">{resend.data.message}</Notice>}
      {resend.isError && <Notice tone="error">{errorMessage(resend.error)}</Notice>}
      <Button
        variant="outline"
        pending={resend.isPending}
        onClick={() => {
          resend.mutate();
        }}
      >
        Reenviar email
      </Button>
    </div>
  );
}

function Checkout({
  image,
  returnPath,
  onUnlocked,
}: {
  image: PublicImage;
  returnPath: string;
  onUnlocked: UnlockDialogProps['onUnlocked'];
}) {
  const wallet = useWallet();
  const unlock = useUnlockImage();

  if (wallet.isPending) return <Loading label="Consultando tu saldo…" />;
  if (wallet.isError) {
    return (
      <ErrorState message={errorMessage(wallet.error)} onRetry={() => void wallet.refetch()} />
    );
  }

  const price = image.priceCoins ?? 0;
  const balance = wallet.data.wallet.balanceCoins;
  const plan = planUnlock(price, balance);
  // Si el servidor dice que no alcanza (otra pestaña gastó coins), se ofrece comprar.
  const serverSaysMissing =
    unlock.error instanceof ApiError && unlock.error.code === 'INSUFFICIENT_COINS';

  return (
    <div className="space-y-5">
      <dl className="divide-y divide-line border-y border-line">
        <Row label="Precio">
          <PriceTicket coins={price} size="sm" />
        </Row>
        <Row label="Tu saldo">{formatCoins(balance)}</Row>
        {plan.canAfford ? (
          <Row label="Te quedan" strong>
            {formatCoins(plan.remaining)}
          </Row>
        ) : (
          <Row label="Te faltan" strong>
            <span className="text-danger">{formatCoins(plan.missing)}</span>
          </Row>
        )}
      </dl>

      {plan.canAfford && !serverSaysMissing ? (
        <>
          {unlock.isError && <Notice tone="error">{errorMessage(unlock.error)}</Notice>}
          <Button
            size="lg"
            className="w-full"
            pending={unlock.isPending}
            pendingLabel="Desbloqueando…"
            onClick={() => {
              unlock.mutate(image.id, {
                onSuccess: (result) => {
                  onUnlocked(image.id, result.balanceCoins, result.alreadyUnlocked);
                },
              });
            }}
          >
            Desbloquear por {formatCoins(price)}
          </Button>
          <p className="text-center text-sm text-ink-soft">
            Se descuenta de tu saldo una sola vez. Vas a poder ver la foto cuando quieras desde “Mis
            fotos”.
          </p>
        </>
      ) : (
        <BuyCoins missing={Math.max(plan.missing, 1)} returnPath={returnPath} />
      )}
    </div>
  );
}

function Row({
  label,
  strong = false,
  children,
}: {
  label: string;
  strong?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-4 py-2.5">
      <dt className={strong ? 'font-bold' : 'text-ink-soft'}>{label}</dt>
      <dd className={`numeral ${strong ? 'text-3xl' : 'text-2xl'}`}>{children}</dd>
    </div>
  );
}

/** Compra de coins sin perder la foto: se guarda la ruta para volver después del pago. */
export function BuyCoins({
  missing,
  returnPath,
  heading = 'Cargá coins y volvé a esta foto',
  shortLabel = 'no te alcanza para esta foto',
}: {
  missing: number;
  returnPath: string;
  heading?: string;
  shortLabel?: string;
}) {
  const packages = useCoinPackages();
  const purchase = useStartPurchase();
  const [chosen, setChosen] = useState<string | null>(null);

  if (packages.isPending) return <Loading label="Cargando paquetes…" />;
  if (packages.isError) {
    return (
      <ErrorState message={errorMessage(packages.error)} onRetry={() => void packages.refetch()} />
    );
  }
  if (packages.data.items.length === 0) {
    return <Notice tone="info">Por ahora no hay paquetes de coins a la venta.</Notice>;
  }

  const options = suggestPackages(packages.data.items, missing);

  return (
    <div className="space-y-3">
      <h3 className="text-lg font-bold">{heading}</h3>
      {purchase.isError && <Notice tone="error">{errorMessage(purchase.error)}</Notice>}
      <ul className="space-y-2">
        {options.map(({ pack, covers, recommended }) => (
          <li key={pack.id}>
            <button
              type="button"
              disabled={purchase.isPending}
              onClick={() => {
                setChosen(pack.id);
                saveReturnTo(returnPath);
                purchase.mutate(pack.id);
              }}
              className={`flex w-full items-center justify-between gap-4 border px-4 py-3 text-left hover:border-ink hover:bg-paper-sunken disabled:opacity-60 ${recommended ? 'border-ink bg-paper-sunken' : 'border-line'}`}
            >
              <span>
                <span className="block text-2xl numeral">{formatCoins(pack.coins)}</span>
                <span className="text-sm text-ink-soft">
                  {recommended ? 'Recomendado · ' : ''}
                  {covers ? 'te alcanza' : shortLabel}
                </span>
              </span>
              <span className="font-bold tabular-nums">
                {purchase.isPending && chosen === pack.id
                  ? 'Yendo a pagar…'
                  : formatMoney(pack.priceCents, pack.currency)}
              </span>
            </button>
          </li>
        ))}
      </ul>
      <p className="text-sm text-ink-soft">
        Vas a la pasarela de pago. Las coins se acreditan cuando el pago se confirma.
      </p>
    </div>
  );
}
