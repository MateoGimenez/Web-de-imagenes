import {
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
  useId,
} from 'react';

const CONTROL =
  'w-full rounded-none border border-line bg-paper-raised px-3.5 text-ink placeholder:text-ink-muted ' +
  'transition-[border-color,box-shadow] duration-200 ' +
  'focus:border-ink focus:outline-none focus-visible:outline-none ' +
  'focus:shadow-[0_0_0_3px_oklch(0.21_0.004_250/0.1)] ' +
  'aria-invalid:border-danger disabled:bg-paper-sunken disabled:text-ink-muted';

interface FieldShellProps {
  id: string;
  label: string;
  hint?: ReactNode;
  error?: string | undefined;
  children: ReactNode;
  /** Texto a la derecha de la etiqueta (p. ej. un contador). */
  aside?: ReactNode;
}

function FieldShell({ id, label, hint, error, aside, children }: FieldShellProps) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-sm font-semibold">
          {label}
        </label>
        {aside}
      </div>
      {children}
      {hint && !error && (
        <p id={`${id}-hint`} className="text-sm text-ink-soft">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="text-sm font-medium text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

function describedBy(id: string, hint: unknown, error: unknown): string | undefined {
  if (error) return `${id}-error`;
  if (hint) return `${id}-hint`;
  return undefined;
}

interface TextFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'id'> {
  name: string;
  label: string;
  hint?: ReactNode;
  error?: string | undefined;
}

export function TextField({ label, hint, error, className = '', ...rest }: TextFieldProps) {
  const id = useId();
  return (
    <FieldShell id={id} label={label} hint={hint} error={error}>
      <input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, hint, error)}
        className={`${CONTROL} h-11 ${className}`}
        {...rest}
      />
    </FieldShell>
  );
}

interface TextAreaProps extends Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'id'> {
  name: string;
  label: string;
  hint?: ReactNode;
  error?: string | undefined;
  /** Si se pasa, muestra "120/500" (el valor lo maneja quien lo usa). */
  count?: { current: number; max: number };
}

export function TextArea({ label, hint, error, count, className = '', ...rest }: TextAreaProps) {
  const id = useId();
  const aside = count && (
    <span
      className={`text-xs tabular-nums ${count.current > count.max ? 'font-semibold text-danger' : 'text-ink-muted'}`}
    >
      {count.current}/{count.max}
    </span>
  );
  return (
    <FieldShell id={id} label={label} hint={hint} error={error} aside={aside}>
      <textarea
        id={id}
        rows={3}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, hint, error)}
        className={`${CONTROL} py-2 ${className}`}
        {...rest}
      />
    </FieldShell>
  );
}

interface SelectFieldProps<T extends string> extends Omit<
  SelectHTMLAttributes<HTMLSelectElement>,
  'id' | 'value' | 'onChange'
> {
  name: string;
  label: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
}

/** Lista desplegable nativa (para filtros con más de tres opciones). */
export function SelectField<T extends string>({
  label,
  value,
  options,
  onChange,
  className = '',
  ...rest
}: SelectFieldProps<T>) {
  const id = useId();
  return (
    <FieldShell id={id} label={label}>
      <select
        id={id}
        value={value}
        onChange={(event) => {
          const next = options.find((o) => o.value === event.target.value);
          if (next) onChange(next.value);
        }}
        className={`${CONTROL} h-11 pr-8 ${className}`}
        {...rest}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </FieldShell>
  );
}

interface SegmentedOption<T extends string> {
  value: T;
  label: string;
}

interface SegmentedProps<T extends string> {
  legend: string;
  name: string;
  value: T;
  options: readonly SegmentedOption<T>[];
  onChange: (value: T) => void;
}

/** Selector de dos o tres opciones excluyentes (radios con aspecto de botones). */
export function Segmented<T extends string>({
  legend,
  name,
  value,
  options,
  onChange,
}: SegmentedProps<T>) {
  return (
    <fieldset className="space-y-1.5">
      <legend className="text-sm font-semibold">{legend}</legend>
      <div className="inline-flex border border-line">
        {options.map((option) => (
          <label
            key={option.value}
            className="relative cursor-pointer px-4 py-2 text-sm font-semibold not-last:border-r not-last:border-line has-checked:bg-ink has-checked:text-paper-raised has-focus-visible:outline-2 has-focus-visible:outline-ink"
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={value === option.value}
              onChange={() => {
                onChange(option.value);
              }}
              className="sr-only"
            />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
