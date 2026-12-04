import type { AdminPackage } from '@app/shared';
import { Pencil, Plus } from 'lucide-react';
import { type SubmitEvent, useState } from 'react';
import { Button } from '../../components/ui/Button';
import { Dialog } from '../../components/ui/Dialog';
import { Segmented, TextField } from '../../components/ui/Field';
import { Notice } from '../../components/ui/Notice';
import { EmptyState, ErrorState } from '../../components/ui/States';
import { useToast } from '../../components/ui/toast-context';
import { errorMessage } from '../../lib/api-client';
import type { FieldErrors } from '../../lib/forms';
import { formatCoins, formatMoney } from '../wallet/format';
import { buildPackage } from './admin-forms';
import { Chip, SheetSkeleton } from './AdminKit';
import { centsToMoneyInput } from './money';
import { useAdminPackages, useSavePackage } from './use-admin';

/** null = cerrado; 'new' = crear; un paquete = editarlo. */
type Editing = AdminPackage | 'new' | null;

/** Paquetes de coins que se venden en la billetera. */
export function PackagesSection() {
  const packages = useAdminPackages();
  const [editing, setEditing] = useState<Editing>(null);
  const items = packages.data?.items ?? [];

  return (
    <section aria-labelledby="paquetes" className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="paquetes" className="text-[1.35rem] display">
          Paquetes de coins
        </h2>
        <Button
          icon={<Plus aria-hidden className="size-4" />}
          onClick={() => {
            setEditing('new');
          }}
        >
          Nuevo paquete
        </Button>
      </div>

      {packages.isPending ? (
        <SheetSkeleton rows={3} />
      ) : packages.isError ? (
        <ErrorState
          message={errorMessage(packages.error)}
          onRetry={() => void packages.refetch()}
        />
      ) : items.length === 0 ? (
        <EmptyState title="Sin paquetes">
          Sin paquetes activos nadie puede comprar coins. Creá el primero.
        </EmptyState>
      ) : (
        <ul className="border-t border-line">
          {items.map((pack) => (
            <li
              key={pack.id}
              className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 border-b border-rule py-3 sm:grid-cols-[minmax(0,1fr)_10rem_10rem_auto]"
            >
              <span className="min-w-0">
                <span className="block truncate font-semibold">{pack.name}</span>
                <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-soft">
                  {pack.isActive ? (
                    <Chip label="A la venta" className="bg-ok-soft text-ok" />
                  ) : (
                    <Chip label="Pausado" className="bg-paper-sunken text-ink-soft" />
                  )}
                  <span className="tabular-nums">Orden {pack.sortOrder}</span>
                  <span className="tabular-nums">
                    {pack.purchaseCount} {pack.purchaseCount === 1 ? 'compra' : 'compras'}
                  </span>
                </span>
              </span>
              <span className="text-right font-bold tabular-nums sm:text-left">
                {formatCoins(pack.coins)}
              </span>
              <span className="tabular-nums max-sm:col-start-1">
                {formatMoney(pack.priceCents, pack.currency)}
              </span>
              <Button
                variant="ghost"
                size="sm"
                className="justify-self-end"
                icon={<Pencil aria-hidden className="size-4" />}
                onClick={() => {
                  setEditing(pack);
                }}
              >
                Editar
              </Button>
            </li>
          ))}
        </ul>
      )}
      <p className="text-sm text-ink-soft">
        Cambiar un precio no afecta las compras ya iniciadas: cada compra guarda el precio del
        momento. Los paquetes no se borran: se pausan.
      </p>

      <Dialog
        open={editing !== null}
        onClose={() => {
          setEditing(null);
        }}
        title={editing === 'new' ? 'Nuevo paquete' : 'Editar paquete'}
      >
        {editing !== null && (
          <PackageForm
            key={editing === 'new' ? 'new' : editing.id}
            pack={editing === 'new' ? null : editing}
            onDone={() => {
              setEditing(null);
            }}
          />
        )}
      </Dialog>
    </section>
  );
}

const STATUS_OPTIONS = [
  { value: 'on', label: 'A la venta' },
  { value: 'off', label: 'Pausado' },
] as const;

const text = (form: FormData, name: string) => {
  const value = form.get(name);
  return typeof value === 'string' ? value : '';
};

function PackageForm({ pack, onDone }: { pack: AdminPackage | null; onDone: () => void }) {
  const save = useSavePackage();
  const toast = useToast();
  const [active, setActive] = useState<'on' | 'off'>(pack && !pack.isActive ? 'off' : 'on');
  const [errors, setErrors] = useState<FieldErrors>({});

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const result = buildPackage({
      name: text(form, 'name'),
      coins: text(form, 'coins'),
      price: text(form, 'price'),
      currency: text(form, 'currency'),
      sortOrder: text(form, 'sortOrder'),
      isActive: active === 'on',
    });
    setErrors(result.ok ? {} : result.errors);
    if (!result.ok) return;
    save.mutate(
      { packageId: pack?.id ?? null, input: result.data },
      {
        onSuccess: ({ package: saved }) => {
          toast({ message: pack ? `Guardaste “${saved.name}”.` : `Creaste “${saved.name}”.` });
          onDone();
        },
      },
    );
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-5">
      <TextField
        name="name"
        label="Nombre"
        defaultValue={pack?.name}
        maxLength={60}
        error={errors.name}
      />
      <div className="grid gap-5 sm:grid-cols-2">
        <TextField
          name="coins"
          label="Coins"
          inputMode="numeric"
          defaultValue={pack?.coins}
          error={errors.coins}
        />
        <TextField
          name="price"
          label="Precio"
          inputMode="decimal"
          hint="En pesos, con coma para los centavos: 1500 o 1.500,50"
          defaultValue={pack ? centsToMoneyInput(pack.priceCents) : ''}
          error={errors.price}
        />
        <TextField
          name="currency"
          label="Moneda"
          defaultValue={pack?.currency ?? 'ARS'}
          maxLength={3}
          className="uppercase"
          error={errors.currency}
        />
        <TextField
          name="sortOrder"
          label="Orden en la tienda"
          inputMode="numeric"
          hint="Menor = aparece primero"
          defaultValue={pack?.sortOrder ?? 0}
          error={errors.sortOrder}
        />
      </div>
      <Segmented
        legend="Estado"
        name="active"
        value={active}
        options={STATUS_OPTIONS}
        onChange={setActive}
      />
      {pack && pack.purchaseCount > 0 && (
        <Notice tone="info">
          Este paquete ya tiene {pack.purchaseCount}{' '}
          {pack.purchaseCount === 1 ? 'compra' : 'compras'}. Los cambios valen para las compras
          nuevas.
        </Notice>
      )}
      {save.isError && <Notice tone="error">{errorMessage(save.error)}</Notice>}
      <div className="flex flex-wrap gap-3">
        <Button type="submit" pending={save.isPending} pendingLabel="Guardando…">
          {pack ? 'Guardar cambios' : 'Crear paquete'}
        </Button>
        <Button variant="ghost" onClick={onDone}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}
