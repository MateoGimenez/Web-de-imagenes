import type { ReactNode } from 'react';

// Componentes de formulario básicos. El diseño definitivo se hace en la etapa 6 (/impeccable).

interface TextFieldProps {
  name: string;
  label: string;
  type?: 'text' | 'email' | 'password';
  autoComplete?: string;
  error?: string | undefined;
  defaultValue?: string;
}

export function TextField({
  name,
  label,
  type = 'text',
  autoComplete,
  error,
  defaultValue,
}: TextFieldProps) {
  const errorId = `${name}-error`;
  return (
    <label className="block space-y-1">
      <span className="text-sm font-medium">{label}</span>
      <input
        name={name}
        type={type}
        autoComplete={autoComplete}
        defaultValue={defaultValue}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 outline-none focus:border-neutral-900 aria-invalid:border-red-500"
      />
      {error && (
        <span id={errorId} className="text-sm text-red-600">
          {error}
        </span>
      )}
    </label>
  );
}

export function SubmitButton({ pending, children }: { pending: boolean; children: ReactNode }) {
  return (
    <button
      type="submit"
      disabled={pending}
      className="w-full rounded-lg bg-neutral-900 px-4 py-2 font-medium text-white disabled:opacity-60"
    >
      {pending ? 'Un momento…' : children}
    </button>
  );
}

export function Alert({ tone, children }: { tone: 'error' | 'success'; children: ReactNode }) {
  const classes = tone === 'error' ? 'bg-red-50 text-red-800' : 'bg-emerald-50 text-emerald-800';
  return (
    <p role={tone === 'error' ? 'alert' : 'status'} className={`rounded-lg px-3 py-2 ${classes}`}>
      {children}
    </p>
  );
}

export function FormCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mx-auto max-w-sm space-y-4 rounded-2xl bg-white p-6 shadow-sm">
      <h1 className="text-xl font-semibold">{title}</h1>
      {children}
    </section>
  );
}
