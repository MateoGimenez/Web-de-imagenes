import { type KeyboardEvent, useId } from 'react';
import { useSearchParams } from 'react-router';
import { ButtonLink } from '../components/ui/Button';
import { Container, PageBand } from '../components/ui/Layout';
import { EmptyState } from '../components/ui/States';
import { useMe } from '../features/auth/use-auth';
import { MyPhotosSheet } from '../features/creator/MyPhotosSheet';
import { ProfileEditor } from '../features/creator/ProfileEditor';
import { SalesSummary } from '../features/creator/SalesSummary';
import { UploadPanel } from '../features/creator/UploadPanel';

const TABS = [
  { id: 'fotos', label: 'Fotos y ventas' },
  { id: 'perfil', label: 'Perfil' },
] as const;
type TabId = (typeof TABS)[number]['id'];

/** Panel del fotógrafo: ventas, subir fotos, administrarlas y editar el perfil. */
export function CreatorDashboardPage() {
  const { data } = useMe();
  const handle = data?.user?.creatorHandle;
  const [searchParams, setSearchParams] = useSearchParams();
  const tab: TabId = searchParams.get('seccion') === 'perfil' ? 'perfil' : 'fotos';
  const baseId = useId();

  if (!handle) {
    return (
      <Container className="py-16">
        <title>Panel de fotógrafo</title>
        <EmptyState
          title="Primero activá tu perfil"
          action={<ButtonLink to="/cuenta#fotografo">Activar perfil de fotógrafo</ButtonLink>}
        >
          Para publicar fotos necesitás un perfil de fotógrafo. Se activa en un paso desde tu
          cuenta.
        </EmptyState>
      </Container>
    );
  }

  function select(id: TabId) {
    setSearchParams(id === 'fotos' ? {} : { seccion: id }, { replace: true });
  }

  function onTabKey(event: KeyboardEvent) {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
    const next = tab === 'fotos' ? 'perfil' : 'fotos';
    select(next);
    document.getElementById(`${baseId}-${next}-tab`)?.focus();
  }

  return (
    <>
      <title>Panel de fotógrafo</title>
      <PageBand
        title="Panel"
        meta={<span className="font-semibold">@{handle}</span>}
        actions={
          <ButtonLink
            to={`/c/${handle}`}
            className="border-2 border-white bg-transparent text-white hover:bg-white hover:text-club"
          >
            Ver mi perfil público
          </ButtonLink>
        }
      />
      <Container className="mt-8">
        <div
          role="tablist"
          aria-label="Secciones del panel"
          className="flex gap-6 border-b-[3px] border-ink"
        >
          {TABS.map((t) => (
            <button
              key={t.id}
              id={`${baseId}-${t.id}-tab`}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              aria-controls={`${baseId}-${t.id}-panel`}
              tabIndex={tab === t.id ? 0 : -1}
              onKeyDown={onTabKey}
              onClick={() => {
                select(t.id);
              }}
              className="-mb-[3px] border-b-[6px] border-transparent pt-2 pb-2.5 text-lg font-bold text-ink-soft hover:text-ink aria-selected:border-club aria-selected:text-ink"
            >
              {t.label}
            </button>
          ))}
        </div>
        <div
          role="tabpanel"
          id={`${baseId}-${tab}-panel`}
          aria-labelledby={`${baseId}-${tab}-tab`}
          className="mt-8 space-y-12"
        >
          {tab === 'fotos' ? (
            <>
              <SalesSummary />
              <UploadPanel />
              <MyPhotosSheet />
            </>
          ) : (
            <ProfileEditor handle={handle} />
          )}
        </div>
      </Container>
    </>
  );
}
