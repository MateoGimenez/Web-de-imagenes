import type { PublicCreator } from '@app/shared';
import { ArrowRight } from 'lucide-react';
import { useEffect } from 'react';
import { Link, useLocation } from 'react-router';
import { Button, ButtonLink } from '../components/ui/Button';
import { Container, SectionHeading } from '../components/ui/Layout';
import { EmptyState, ErrorState } from '../components/ui/States';
import { PriceTicket, Stamp } from '../components/ui/Ticket';
import { BRAND_NAME } from '../config/brand';
import { useMe } from '../features/auth/use-auth';
import { useCreators } from '../features/images/use-images';
import { errorMessage } from '../lib/api-client';

export function HomePage() {
  const location = useLocation();

  // Los enlaces "/#fotografos" llevan a la lista.
  useEffect(() => {
    if (location.hash === '#fotografos') {
      document.getElementById('fotografos')?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [location.hash]);

  return (
    <>
      <title>{`${BRAND_NAME}: fotos de tus eventos`}</title>
      <Hero />
      <HowItWorks />
      <Container className="mt-20 space-y-8">
        <SectionHeading id="fotografos">Fotógrafos</SectionHeading>
        <CreatorList />
      </Container>
    </>
  );
}

function Hero() {
  const { data } = useMe();
  const user = data?.user;
  const photographerLink = user?.creatorHandle
    ? '/creador'
    : user
      ? '/cuenta#fotografo'
      : '/registro';

  return (
    <section className="bg-club text-white">
      <Container className="grid gap-10 pt-12 pb-14 sm:pt-16 lg:grid-cols-[1.4fr_1fr] lg:items-end lg:pb-20">
        <div>
          <h1 className="text-[clamp(3.5rem,11vw,6rem)] display">
            Las fotos de tu partido, en calidad original.
          </h1>
          <p className="mt-6 max-w-xl text-lg text-club-ink">
            Los fotógrafos suben las fotos del evento. Las mirás gratis en vista previa y
            desbloqueás con coins las que querés guardar.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <ButtonLink to="/#fotografos" variant="light" size="lg">
              Buscar fotógrafo
            </ButtonLink>
            <ButtonLink
              to={photographerLink}
              size="lg"
              className="border-2 border-white bg-transparent hover:bg-white hover:text-club"
            >
              Soy fotógrafo
            </ButtonLink>
          </div>
        </div>
        <ScoreSheet />
      </Container>
    </section>
  );
}

/**
 * "Planilla" que explica las tres marcas de una foto con los mismos componentes
 * que se usan en la galería (no son datos reales).
 */
function ScoreSheet() {
  return (
    <div aria-hidden className="border-[3px] border-white bg-club-deep p-5">
      <p className="text-lg font-bold">Así se marca cada foto</p>
      <ul className="mt-3 divide-y-2 divide-white/25">
        <li className="flex items-center justify-between py-3">
          <span className="text-5xl numeral">
            <span className="align-top text-lg">Nº</span>03
          </span>
          <span className="inline-flex h-8 items-center border-2 border-white px-3 text-lg numeral uppercase">
            Gratis
          </span>
        </li>
        <li className="flex items-center justify-between py-3">
          <span className="text-5xl numeral">
            <span className="align-top text-lg">Nº</span>07
          </span>
          <PriceTicket coins={25} />
        </li>
        <li className="flex items-center justify-between py-3">
          <span className="text-5xl numeral">
            <span className="align-top text-lg">Nº</span>12
          </span>
          <Stamp tone="light">Tuya</Stamp>
        </li>
      </ul>
    </div>
  );
}

const STEPS = [
  {
    title: 'Entrá al perfil del fotógrafo',
    text: 'Cada fotógrafo tiene su página con todas las fotos del evento, numeradas.',
  },
  {
    title: 'Mirá las vistas previas',
    text: 'Las gratis se ven completas. Las de pago, con marca de agua y su precio en coins.',
  },
  {
    title: 'Desbloqueá la tuya',
    text: 'Pagás con coins una sola vez y la foto queda en “Mis fotos” en calidad original.',
  },
] as const;

function HowItWorks() {
  return (
    <Container className="mt-16">
      <SectionHeading>Cómo funciona</SectionHeading>
      <ol className="mt-2 grid gap-x-10 md:grid-cols-3">
        {STEPS.map((step, i) => (
          <li key={step.title} className="flex gap-4 border-b-2 border-ink py-6 md:border-b-0">
            <span aria-hidden className="text-7xl numeral text-club">
              {i + 1}
            </span>
            <div className="pt-1">
              <h3 className="text-xl font-bold">{step.title}</h3>
              <p className="mt-1.5 text-ink-soft">{step.text}</p>
            </div>
          </li>
        ))}
      </ol>
    </Container>
  );
}

function CreatorList() {
  const creators = useCreators();

  if (creators.isPending) {
    return (
      <div
        role="status"
        aria-label="Cargando fotógrafos"
        className="grid gap-6 md:grid-cols-2 xl:grid-cols-3"
      >
        {Array.from({ length: 3 }, (_, i) => (
          <div key={i} className="aspect-[16/10] animate-pulse bg-paper-sunken" />
        ))}
      </div>
    );
  }
  if (creators.isError) {
    return (
      <ErrorState message={errorMessage(creators.error)} onRetry={() => void creators.refetch()} />
    );
  }

  const items = creators.data.pages.flatMap((page) => page.items);
  if (items.length === 0) {
    return (
      <EmptyState title="Todavía no hay fotógrafos">
        Cuando un fotógrafo publique sus primeras fotos, va a aparecer acá.
      </EmptyState>
    );
  }

  return (
    <>
      <ul className="grid gap-x-6 gap-y-10 md:grid-cols-2 xl:grid-cols-3">
        {items.map((creator) => (
          <li key={creator.handle}>
            <CreatorEntry creator={creator} />
          </li>
        ))}
      </ul>
      {creators.hasNextPage && (
        <div className="flex justify-center">
          <Button
            variant="outline"
            pending={creators.isFetchingNextPage}
            onClick={() => void creators.fetchNextPage()}
          >
            Ver más fotógrafos
          </Button>
        </div>
      )}
    </>
  );
}

function CreatorEntry({ creator }: { creator: PublicCreator }) {
  return (
    <Link to={`/c/${creator.handle}`} className="group block">
      <span className="relative block aspect-[16/10] overflow-hidden bg-club">
        {creator.coverUrl ? (
          <img
            src={creator.coverUrl}
            alt=""
            loading="lazy"
            className="size-full object-cover transition-transform duration-500 ease-[var(--ease-out-expo)] group-hover:scale-[1.04]"
          />
        ) : (
          <span
            aria-hidden
            className="absolute -right-2 -bottom-4 text-[9rem] display text-club-deep"
          >
            {creator.displayName.charAt(0)}
          </span>
        )}
        {creator.avatarUrl && (
          <img
            src={creator.avatarUrl}
            alt=""
            loading="lazy"
            className="absolute bottom-3 left-3 size-14 border-2 border-white object-cover"
          />
        )}
      </span>
      <span className="flex items-end justify-between gap-3 border-b-[3px] border-ink py-3">
        <span className="min-w-0">
          <span className="block truncate text-4xl display group-hover:text-club">
            {creator.displayName}
          </span>
          <span className="mt-1 block text-sm text-ink-soft">
            @{creator.handle} ·{' '}
            <span className="tabular-nums">
              {creator.imageCount} {creator.imageCount === 1 ? 'foto' : 'fotos'}
            </span>
          </span>
        </span>
        <ArrowRight
          aria-hidden
          className="mb-1 size-6 shrink-0 transition-transform group-hover:translate-x-1"
        />
      </span>
    </Link>
  );
}
