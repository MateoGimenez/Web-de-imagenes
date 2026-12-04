import { ButtonLink } from '../components/ui/Button';
import { Container } from '../components/ui/Layout';

/** 404: una pared con el marco vacío y su cartela, como cuando se descuelga una obra. */
export function NotFoundPage() {
  return (
    <div className="bg-wall">
      <Container className="grid items-center gap-12 py-16 sm:py-24 md:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)]">
        <title>Página no encontrada</title>
        <div>
          <h1 className="text-[clamp(2.25rem,5vw,3.75rem)] display">Esta sala está vacía</h1>
          <p className="mt-4 max-w-prose text-ink-soft">
            Puede que el enlace esté mal escrito o que el evento ya no esté publicado.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <ButtonLink to="/">Ir al inicio</ButtonLink>
            <ButtonLink to="/#eventos" variant="outline">
              Ver eventos
            </ButtonLink>
          </div>
        </div>
        <div aria-hidden>
          <div className="border border-line bg-paper-raised p-3 shadow-[0_30px_50px_-32px_oklch(0_0_0/0.5)]">
            <div className="grid aspect-[3/2] place-items-center bg-paper-sunken">
              <span className="text-[clamp(3rem,9vw,6rem)] numeral text-ink-muted/60">404</span>
            </div>
          </div>
          <p className="mt-3 inline-flex border border-line bg-paper-raised px-2.5 py-1 text-xs font-semibold text-ink-soft">
            Obra retirada
          </p>
        </div>
      </Container>
    </div>
  );
}
