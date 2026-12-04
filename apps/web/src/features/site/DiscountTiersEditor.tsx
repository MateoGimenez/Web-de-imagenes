import { type DiscountTier, discountTiersSchema, quoteCart } from '@app/shared';
import { Plus, X } from 'lucide-react';
import { type SubmitEvent, useId, useState } from 'react';
import { Button } from '../../components/ui/Button';
import { TextField } from '../../components/ui/Field';
import { Notice } from '../../components/ui/Notice';
import { ErrorState, Loading } from '../../components/ui/States';
import { useToast } from '../../components/ui/toast-context';
import { errorMessage } from '../../lib/api-client';
import { parsePriceInput, usePriceFormatter } from '../../lib/money';
import { useMyAlbums } from '../albums/use-albums';
import { sortedTiers, tierLabel } from './discounts';
import { useSite } from './use-site';
import { useSaveSiteSettings } from './use-site-admin';

const MAX_TIERS = 5;
const DEFAULT_EXAMPLE_CENTS = 200_000;

interface Row {
  key: number;
  minPhotos: string;
  percent: string;
}
type RowErrors = Partial<Record<'minPhotos' | 'percent', string>>;

let nextKey = 0;
const toRow = (tier: DiscountTier): Row => ({
  key: nextKey++,
  minPhotos: String(tier.minPhotos),
  percent: String(tier.percent),
});

const integer = (text: string) => (/^\d+$/.test(text.trim()) ? Number(text.trim()) : Number.NaN);

/** Valida los escalones con el mismo esquema que la API y ubica cada error en su campo. */
function validate(rows: Row[]):
  | { ok: true; tiers: DiscountTier[] }
  | {
      ok: false;
      rowErrors: Record<number, RowErrors>;
      formError: string | null;
    } {
  const rowErrors: Record<number, RowErrors> = {};
  rows.forEach((row, i) => {
    const errors: RowErrors = {};
    if (Number.isNaN(integer(row.minPhotos))) errors.minPhotos = 'Número entero';
    if (Number.isNaN(integer(row.percent))) errors.percent = 'Número entero';
    if (errors.minPhotos ?? errors.percent) rowErrors[i] = errors;
  });
  if (Object.keys(rowErrors).length > 0) return { ok: false, rowErrors, formError: null };

  const candidate = rows.map((row) => ({
    minPhotos: integer(row.minPhotos),
    percent: integer(row.percent),
  }));
  const parsed = discountTiersSchema.safeParse(candidate);
  if (parsed.success) return { ok: true, tiers: parsed.data };

  let formError: string | null = null;
  for (const issue of parsed.error.issues) {
    const [index, field] = issue.path;
    if (typeof index === 'number' && (field === 'minPhotos' || field === 'percent')) {
      rowErrors[index] = { ...rowErrors[index], [field]: issue.message };
    } else {
      formError ??= issue.message;
    }
  }
  return { ok: false, rowErrors, formError };
}

/** Panel > Tu web > Descuentos por cantidad. */
export function DiscountTiersEditor() {
  const site = useSite();
  if (site.isPending) return <Loading label="Cargando descuentos…" />;
  if (site.isError) {
    return <ErrorState message={errorMessage(site.error)} onRetry={() => void site.refetch()} />;
  }
  // Al guardar cambia lo vigente y el formulario arranca de nuevo con eso.
  return (
    <TiersForm key={JSON.stringify(site.data.discountTiers)} saved={site.data.discountTiers} />
  );
}

function TiersForm({ saved }: { saved: DiscountTier[] }) {
  const save = useSaveSiteSettings();
  const toast = useToast();
  const [rows, setRows] = useState<Row[]>(() => sortedTiers(saved).map(toRow));
  const [showErrors, setShowErrors] = useState(false);
  const result = validate(rows);
  const savedKey = JSON.stringify(sortedTiers(saved));
  const dirty = !result.ok || JSON.stringify(sortedTiers(result.tiers)) !== savedKey;

  function update(index: number, patch: Partial<Row>) {
    setRows((current) => current.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  }

  function addRow() {
    const last = rows.at(-1);
    const lastMin = last ? integer(last.minPhotos) : Number.NaN;
    const lastPercent = last ? integer(last.percent) : Number.NaN;
    setRows((current) => [
      ...current,
      toRow({
        minPhotos: Number.isNaN(lastMin) ? 3 : lastMin + 2,
        percent: Number.isNaN(lastPercent) ? 10 : Math.min(lastPercent + 5, 90),
      }),
    ]);
  }

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    setShowErrors(true);
    if (!result.ok) {
      const form = event.currentTarget;
      requestAnimationFrame(() => {
        form.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
      });
      return;
    }
    save.mutate(
      { discountTiers: sortedTiers(result.tiers) },
      {
        onSuccess: ({ discountTiers }) => {
          toast({
            message:
              discountTiers.length === 0
                ? 'Listo: sin descuentos por cantidad.'
                : 'Descuentos guardados. Ya se ven en el carrito.',
          });
        },
      },
    );
  }

  const errors = !result.ok && showErrors ? result : null;

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-6">
      {rows.length === 0 ? (
        <p className="border-y border-line py-6 text-ink-soft">
          Sin descuentos: cada foto se cobra a su precio, compren una o veinte. Sumá un escalón para
          premiar a quien lleva varias.
        </p>
      ) : (
        <ol className="space-y-3">
          {rows.map((row, index) => (
            <TierRow
              key={row.key}
              row={row}
              index={index}
              errors={errors?.rowErrors[index]}
              onChange={(patch) => {
                update(index, patch);
              }}
              onRemove={() => {
                setRows((current) => current.filter((_, i) => i !== index));
              }}
            />
          ))}
        </ol>
      )}
      {errors?.formError && <Notice tone="error">{errors.formError}</Notice>}
      <div className="flex flex-wrap gap-3">
        <Button
          variant="outline"
          size="sm"
          disabled={rows.length >= MAX_TIERS}
          onClick={addRow}
          icon={<Plus aria-hidden className="size-4" />}
        >
          Agregar escalón
        </Button>
        {rows.length >= MAX_TIERS && (
          <span className="self-center text-sm text-ink-soft">Hasta {MAX_TIERS} escalones.</span>
        )}
      </div>

      {result.ok && result.tiers.length > 0 && <Preview tiers={result.tiers} />}

      {save.isError && <Notice tone="error">{errorMessage(save.error)}</Notice>}
      <div className="flex flex-wrap items-center gap-3 border-t border-line pt-5">
        <Button type="submit" pending={save.isPending} pendingLabel="Guardando…" disabled={!dirty}>
          Guardar descuentos
        </Button>
        {dirty && (
          <Button
            variant="ghost"
            onClick={() => {
              setRows(sortedTiers(saved).map(toRow));
              setShowErrors(false);
              save.reset();
            }}
          >
            Deshacer cambios
          </Button>
        )}
        {!dirty && (
          <span className="text-sm text-ink-soft">
            {saved.length === 0
              ? 'Hoy no hay descuentos.'
              : `Vigente: ${sortedTiers(saved).map(tierLabel).join(' · ')}.`}
          </span>
        )}
      </div>
    </form>
  );
}

function TierRow({
  row,
  index,
  errors,
  onChange,
  onRemove,
}: {
  row: Row;
  index: number;
  errors: RowErrors | undefined;
  onChange: (patch: Partial<Row>) => void;
  onRemove: () => void;
}) {
  return (
    <li className="flex flex-wrap items-start gap-x-4 gap-y-2 border border-line bg-paper-raised px-4 py-3">
      <span className="mt-9 w-6 text-sm font-semibold text-ink-muted tabular-nums">
        {index + 1}.
      </span>
      <div className="flex flex-wrap items-start gap-x-3 gap-y-2">
        <TextField
          name={`minPhotos-${String(row.key)}`}
          label="Desde (fotos)"
          inputMode="numeric"
          autoComplete="off"
          value={row.minPhotos}
          onChange={(event) => {
            onChange({ minPhotos: event.target.value });
          }}
          className="w-28"
          error={errors?.minPhotos}
        />
        <TextField
          name={`percent-${String(row.key)}`}
          label="Descuento (%)"
          inputMode="numeric"
          autoComplete="off"
          value={row.percent}
          onChange={(event) => {
            onChange({ percent: event.target.value });
          }}
          className="w-28"
          error={errors?.percent}
        />
      </div>
      <button
        type="button"
        onClick={onRemove}
        aria-label={`Quitar el escalón ${String(index + 1)}`}
        className="mt-7 ml-auto grid size-10 place-items-center text-ink-soft hover:bg-paper-sunken hover:text-danger"
      >
        <X aria-hidden className="size-5" />
      </button>
    </li>
  );
}

/**
 * Cómo queda el carrito: cuánto paga alguien según cuántas fotos lleve, con un precio de ejemplo
 * (el del primer evento con precio, o $2.000). Se calcula con la misma cuenta que cobra la API.
 */
function Preview({ tiers }: { tiers: DiscountTier[] }) {
  const albums = useMyAlbums().data?.items ?? [];
  const suggested = albums.find((album) => album.priceCents !== null)?.priceCents;
  const price = usePriceFormatter();
  const inputId = useId();
  const [text, setText] = useState(() =>
    String((suggested ?? DEFAULT_EXAMPLE_CENTS) / 100).replace('.', ','),
  );
  const exampleCents = parsePriceInput(text) ?? DEFAULT_EXAMPLE_CENTS;
  const sorted = sortedTiers(tiers);
  const counts = [...new Set([1, ...sorted.map((tier) => tier.minPhotos)])].slice(0, 6);

  return (
    <section aria-labelledby={`${inputId}-titulo`} className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h4 id={`${inputId}-titulo`} className="font-semibold">
          Así lo ve quien compra
        </h4>
        <div className="flex items-center gap-2">
          <label htmlFor={inputId} className="text-sm text-ink-soft">
            Precio por foto de ejemplo
          </label>
          <input
            id={inputId}
            inputMode="decimal"
            value={text}
            onChange={(event) => {
              setText(event.target.value);
            }}
            className="h-9 w-24 border border-line bg-paper-raised px-2 text-right tabular-nums focus:border-ink focus:outline-none"
          />
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[28rem] border-y border-line text-sm">
          <thead>
            <tr className="border-b border-rule text-left">
              <Th>Fotos</Th>
              <Th>Sin descuento</Th>
              <Th>Descuento</Th>
              <Th>Paga</Th>
              <Th>Cada foto sale</Th>
            </tr>
          </thead>
          <tbody>
            {counts.map((n) => {
              const quote = quoteCart(Array<number>(n).fill(exampleCents), sorted);
              return (
                <tr key={n} className="border-b border-rule last:border-b-0">
                  <td className="py-2.5 pr-4 font-semibold tabular-nums">{n}</td>
                  <td className="py-2.5 pr-4 text-ink-soft tabular-nums">
                    {price(quote.subtotalCents)}
                  </td>
                  <td className="py-2.5 pr-4 tabular-nums">
                    {quote.discountPercent > 0
                      ? `−${price(quote.discountCents)} (${String(quote.discountPercent)} %)`
                      : '—'}
                  </td>
                  <td className="py-2.5 pr-4 font-semibold tabular-nums">
                    {price(quote.totalCents)}
                  </td>
                  <td className="py-2.5 text-ink-soft tabular-nums">
                    {price(Math.round(quote.totalCents / n))}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="text-sm text-ink-soft">
        En el carrito se muestra cuántas fotos faltan para el próximo escalón. El descuento se
        redondea a pesos enteros.
      </p>
    </section>
  );
}

function Th({ children }: { children: string }) {
  return (
    <th scope="col" className="py-2 pr-4 text-xs font-[650] tracking-[0.06em] uppercase">
      {children}
    </th>
  );
}
