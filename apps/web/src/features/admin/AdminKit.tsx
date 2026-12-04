import { adminNoteSchema } from '@app/shared';
import { type ReactNode, type SubmitEvent, useState } from 'react';
import { Button } from '../../components/ui/Button';
import { Dialog } from '../../components/ui/Dialog';
import { TextArea } from '../../components/ui/Field';
import { Notice } from '../../components/ui/Notice';
import { errorMessage } from '../../lib/api-client';

/** Estado corto dentro de una fila de planilla: una etiqueta de inventario con filete fino. */
export function Chip({ label, className }: { label: string; className: string }) {
  return (
    <span
      className={`inline-flex h-5 items-center border bg-paper-raised px-1.5 text-xs font-semibold whitespace-nowrap ${className}`}
    >
      {label}
    </span>
  );
}

/** Filas "esqueleto" mientras carga una planilla (mismo alto que las reales). */
export function SheetSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <ul aria-busy className="border-t border-line" aria-label="Cargando">
      {Array.from({ length: rows }, (_, i) => (
        <li key={i} className="flex items-center gap-4 border-b border-rule py-4">
          <span className="aspect-[3/2] w-20 shrink-0 bg-paper-sunken motion-safe:animate-pulse" />
          <span className="h-4 w-1/3 bg-paper-sunken motion-safe:animate-pulse" />
          <span className="ml-auto h-4 w-16 bg-paper-sunken motion-safe:animate-pulse" />
        </li>
      ))}
    </ul>
  );
}

/** "Cargar más" al pie de una planilla paginada. */
export function LoadMore({
  hasMore,
  pending,
  onClick,
  what,
}: {
  hasMore: boolean;
  pending: boolean;
  onClick: () => void;
  /** Qué se carga, para lectores de pantalla cuando hay más de una planilla en la página. */
  what?: string;
}) {
  if (!hasMore) return null;
  return (
    <div className="pt-4">
      <Button
        variant="outline"
        size="sm"
        pending={pending}
        onClick={onClick}
        {...(what && { 'aria-label': `Cargar más ${what}` })}
      >
        Cargar más
      </Button>
    </div>
  );
}

/** Barra de filtros arriba de una planilla. */
export function FilterBar({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-end gap-x-6 gap-y-4">{children}</div>;
}

interface NoteDialogProps {
  open: boolean;
  title: string;
  /** Qué va a pasar (se muestra arriba del motivo). */
  children: ReactNode;
  confirmLabel: string;
  danger?: boolean;
  pending: boolean;
  error: unknown;
  onConfirm: (note: string) => void;
  onClose: () => void;
}

/**
 * Confirmación de una acción del admin con motivo obligatorio. El motivo queda en el
 * registro de acciones, que no se puede editar ni borrar.
 */
export function NoteDialog({ open, onClose, title, ...rest }: NoteDialogProps) {
  return (
    <Dialog open={open} onClose={onClose} title={title} size="md">
      {open && <NoteForm onClose={onClose} {...rest} />}
    </Dialog>
  );
}

const NOTE_MAX = 500;

function NoteForm({
  children,
  confirmLabel,
  danger = false,
  pending,
  error,
  onConfirm,
  onClose,
}: Omit<NoteDialogProps, 'open' | 'title'>) {
  const [note, setNote] = useState('');
  const [noteError, setNoteError] = useState<string>();

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = adminNoteSchema.safeParse(note);
    if (!parsed.success) {
      setNoteError(parsed.error.issues[0]?.message);
      return;
    }
    setNoteError(undefined);
    onConfirm(parsed.data);
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-5">
      <div className="space-y-2">{children}</div>
      <TextArea
        name="note"
        label="Motivo"
        hint="Queda en el registro de acciones. No se puede editar después."
        value={note}
        onChange={(event) => {
          setNote(event.target.value);
        }}
        maxLength={NOTE_MAX}
        count={{ current: note.length, max: NOTE_MAX }}
        error={noteError}
      />
      {error !== null && error !== undefined && <Notice tone="error">{errorMessage(error)}</Notice>}
      <div className="flex flex-wrap gap-3">
        <Button type="submit" variant={danger ? 'danger' : 'primary'} pending={pending}>
          {confirmLabel}
        </Button>
        <Button variant="ghost" onClick={onClose}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}
