import { ApiStatus } from '../features/health/ApiStatus';

export function HomePage() {
  return (
    <section className="space-y-4">
      <h1 className="text-2xl font-semibold">Base del proyecto lista</h1>
      <p className="text-neutral-600">
        Esta página solo comprueba que la web se conecta con la API y la base de datos.
      </p>
      <ApiStatus />
    </section>
  );
}
