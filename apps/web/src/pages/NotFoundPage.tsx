import { ButtonLink } from '../components/ui/Button';
import { Container } from '../components/ui/Layout';

export function NotFoundPage() {
  return (
    <Container className="py-16 sm:py-24">
      <title>Página no encontrada</title>
      <p aria-hidden className="text-[clamp(7rem,30vw,16rem)] numeral text-neon">
        404
      </p>
      <h1 className="mt-2 text-5xl display sm:text-6xl">Esta página no está en el programa</h1>
      <p className="mt-4 max-w-prose text-ink-soft">
        Puede que el enlace esté mal escrito o que el evento ya no esté publicado.
      </p>
      <div className="mt-8 flex flex-wrap gap-3">
        <ButtonLink to="/">Ir al inicio</ButtonLink>
        <ButtonLink to="/#eventos" variant="outline">
          Ver eventos
        </ButtonLink>
      </div>
    </Container>
  );
}
