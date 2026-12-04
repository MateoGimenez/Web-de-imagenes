import { type KeyboardEvent, useEffect, useId } from 'react';
import { useSearchParams } from 'react-router';
import { Container, PageBand } from '../components/ui/Layout';
import { ActionsSection } from '../features/admin/ActionsSection';
import { ImagesSection } from '../features/admin/ImagesSection';
import { OverviewSection } from '../features/admin/OverviewSection';
import { PackagesSection } from '../features/admin/PackagesSection';
import { PurchasesSection } from '../features/admin/PurchasesSection';
import { ReportsSection } from '../features/admin/ReportsSection';
import { UsersSection } from '../features/admin/UsersSection';
import { useAdminOverview } from '../features/admin/use-admin';

const TABS = [
  { id: 'resumen', label: 'Resumen', Panel: OverviewSection },
  { id: 'denuncias', label: 'Denuncias', Panel: ReportsSection },
  { id: 'fotos', label: 'Fotos', Panel: ImagesSection },
  { id: 'usuarios', label: 'Usuarios', Panel: UsersSection },
  { id: 'compras', label: 'Compras', Panel: PurchasesSection },
  { id: 'paquetes', label: 'Paquetes', Panel: PackagesSection },
  { id: 'registro', label: 'Registro', Panel: ActionsSection },
] as const;
type Tab = (typeof TABS)[number];

function findTab(id: string | null): Tab {
  return TABS.find((t) => t.id === id) ?? TABS[0];
}

/** Panel de administración: moderación, usuarios y coins, compras y paquetes. */
export function AdminPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = findTab(searchParams.get('seccion'));
  const baseId = useId();
  const openReports = useAdminOverview().data?.overview.openReports ?? 0;

  // En celular las pestañas se desplazan: que la activa siempre quede a la vista
  // (también cuando aparece el número de denuncias y la corre).
  useEffect(() => {
    document
      .getElementById(`${baseId}-${tab.id}-tab`)
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [baseId, tab.id, openReports]);

  function select(next: Tab) {
    // Cambiar de sección limpia los filtros de la anterior.
    setSearchParams(next.id === 'resumen' ? {} : { seccion: next.id }, { replace: true });
  }

  function onTabKey(event: KeyboardEvent) {
    const index = TABS.indexOf(tab);
    let next: number | null = null;
    if (event.key === 'ArrowRight') next = (index + 1) % TABS.length;
    if (event.key === 'ArrowLeft') next = (index - 1 + TABS.length) % TABS.length;
    if (event.key === 'Home') next = 0;
    if (event.key === 'End') next = TABS.length - 1;
    if (next === null) return;
    event.preventDefault();
    const target = TABS[next] ?? TABS[0];
    select(target);
    document.getElementById(`${baseId}-${target.id}-tab`)?.focus();
  }

  const { Panel } = tab;

  return (
    <>
      <title>Administración</title>
      <PageBand title="Administración" />
      <Container className="mt-8">
        <div
          role="tablist"
          aria-label="Secciones de administración"
          className="-mx-4 flex scroll-px-4 [scrollbar-width:none] gap-6 overflow-x-auto border-b border-line px-4 sm:mx-0 sm:px-0"
        >
          {TABS.map((t) => (
            <button
              key={t.id}
              id={`${baseId}-${t.id}-tab`}
              type="button"
              role="tab"
              aria-selected={tab.id === t.id}
              aria-controls={`${baseId}-${t.id}-panel`}
              tabIndex={tab.id === t.id ? 0 : -1}
              onKeyDown={onTabKey}
              onClick={() => {
                select(t);
              }}
              className="-mb-px flex shrink-0 items-center gap-2 border-b-2 border-transparent pt-2 pb-3 text-base font-semibold whitespace-nowrap text-ink-soft hover:text-ink aria-selected:border-ink aria-selected:text-ink"
            >
              {t.label}
              {t.id === 'denuncias' && openReports > 0 && (
                <span className="inline-flex h-5 min-w-5 items-center justify-center border border-danger/50 px-1 text-xs font-semibold text-danger tabular-nums">
                  {openReports}
                  <span className="sr-only"> sin revisar</span>
                </span>
              )}
            </button>
          ))}
        </div>
        <div
          role="tabpanel"
          id={`${baseId}-${tab.id}-panel`}
          aria-labelledby={`${baseId}-${tab.id}-tab`}
          className="mt-8"
        >
          <Panel />
        </div>
      </Container>
    </>
  );
}
