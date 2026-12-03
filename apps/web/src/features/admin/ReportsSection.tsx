import type { AdminReport, ReportStatus } from '@app/shared';
import { ExternalLink } from 'lucide-react';
import { useState } from 'react';
import { Button } from '../../components/ui/Button';
import { Segmented } from '../../components/ui/Field';
import { Notice } from '../../components/ui/Notice';
import { EmptyState, ErrorState } from '../../components/ui/States';
import { useToast } from '../../components/ui/toast-context';
import { errorMessage } from '../../lib/api-client';
import { Chip, FilterBar, LoadMore, NoteDialog, SheetSkeleton } from './AdminKit';
import {
  formatDateTime,
  IMAGE_STATUS,
  REPORT_REASON_LABELS,
  REPORT_REASON_SHORT,
  REPORT_STATUS,
} from './labels';
import { useAdminOpenOriginal, useAdminReports, useResolveReport } from './use-admin';

const STATUS_OPTIONS = [
  { value: 'OPEN', label: 'Abiertas' },
  { value: 'RESOLVED', label: 'Retiradas' },
  { value: 'DISMISSED', label: 'Descartadas' },
] as const satisfies readonly { value: ReportStatus; label: string }[];

type Resolution = 'dismiss' | 'remove_image';

/** Denuncias de los usuarios: revisar el original, descartar o retirar la foto. */
export function ReportsSection() {
  const [status, setStatus] = useState<ReportStatus>('OPEN');
  const reports = useAdminReports(status);
  const [pending, setPending] = useState<{ report: AdminReport; resolution: Resolution } | null>(
    null,
  );
  const items = reports.data?.pages.flatMap((page) => page.items) ?? [];

  return (
    <section aria-labelledby="denuncias" className="space-y-5">
      <h2 id="denuncias" className="sr-only">
        Denuncias
      </h2>
      <FilterBar>
        <Segmented
          legend="Mostrar"
          name="report-status"
          value={status}
          options={STATUS_OPTIONS}
          onChange={setStatus}
        />
      </FilterBar>

      {reports.isPending ? (
        <SheetSkeleton />
      ) : reports.isError ? (
        <ErrorState message={errorMessage(reports.error)} onRetry={() => void reports.refetch()} />
      ) : items.length === 0 ? (
        <EmptyState title={status === 'OPEN' ? 'Nada para revisar' : 'Sin denuncias'}>
          {status === 'OPEN'
            ? 'Cuando alguien denuncie una foto, aparece acá.'
            : 'Todavía no hay denuncias cerradas de este tipo.'}
        </EmptyState>
      ) : (
        <>
          <ul className="border-t-[3px] border-ink">
            {items.map((report) => (
              <ReportRow
                key={report.id}
                report={report}
                onResolve={(resolution) => {
                  setPending({ report, resolution });
                }}
              />
            ))}
          </ul>
          <LoadMore
            hasMore={reports.hasNextPage}
            pending={reports.isFetchingNextPage}
            onClick={() => void reports.fetchNextPage()}
          />
        </>
      )}

      <ResolveDialog
        pending={pending}
        onClose={() => {
          setPending(null);
        }}
      />
    </section>
  );
}

function ReportRow({
  report,
  onResolve,
}: {
  report: AdminReport;
  onResolve: (resolution: Resolution) => void;
}) {
  const original = useAdminOpenOriginal();
  const open = report.status === 'OPEN';
  const imageStatus = IMAGE_STATUS[report.image.status];

  return (
    <li className="grid grid-cols-[5rem_minmax(0,1fr)] gap-x-4 gap-y-3 border-b-2 border-rule py-4 sm:grid-cols-[7rem_minmax(0,1fr)_auto] sm:items-start">
      {report.image.thumbUrl ? (
        <img
          src={report.image.thumbUrl}
          alt=""
          loading="lazy"
          className="aspect-[3/2] w-full bg-paper-sunken object-cover"
        />
      ) : (
        <span className="aspect-[3/2] w-full bg-paper-sunken" />
      )}
      <div className="min-w-0 space-y-1.5">
        <p className="font-bold">
          <span title={REPORT_REASON_LABELS[report.reason]}>
            {REPORT_REASON_SHORT[report.reason]}
          </span>
          <span className="font-normal text-ink-soft"> · </span>
          <span className="break-words">{report.image.title}</span>
        </p>
        {report.details && (
          <p className="max-w-prose text-sm break-words whitespace-pre-line">“{report.details}”</p>
        )}
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm text-ink-soft">
          {!open && <Chip {...REPORT_STATUS[report.status]} />}
          <Chip {...imageStatus} />
          <span>@{report.image.creatorHandle}</span>
          <span className="break-all">{report.reporterEmail ?? 'Cuenta borrada'}</span>
          <span className="tabular-nums">{formatDateTime(report.createdAt)}</span>
        </p>
      </div>
      <div className="col-span-2 flex flex-wrap gap-2 sm:col-span-1 sm:justify-end">
        <Button
          variant="ghost"
          size="sm"
          pending={original.isPending}
          icon={<ExternalLink aria-hidden className="size-4" />}
          onClick={() => {
            original.open(report.image.id);
          }}
        >
          Ver original
        </Button>
        {open && (
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                onResolve('dismiss');
              }}
            >
              Descartar
            </Button>
            <Button
              variant="danger"
              size="sm"
              onClick={() => {
                onResolve('remove_image');
              }}
            >
              Retirar foto
            </Button>
          </>
        )}
      </div>
      {original.error && (
        <div className="col-span-full">
          <Notice tone="error">{errorMessage(original.error)}</Notice>
        </div>
      )}
    </li>
  );
}

function ResolveDialog({
  pending,
  onClose,
}: {
  pending: { report: AdminReport; resolution: Resolution } | null;
  onClose: () => void;
}) {
  const resolve = useResolveReport();
  const toast = useToast();
  const remove = pending?.resolution === 'remove_image';

  return (
    <NoteDialog
      open={pending !== null}
      title={remove ? '¿Retirar la foto?' : '¿Descartar la denuncia?'}
      confirmLabel={remove ? 'Retirar foto' : 'Descartar denuncia'}
      danger={remove}
      pending={resolve.isPending}
      error={resolve.error}
      onClose={() => {
        resolve.reset();
        onClose();
      }}
      onConfirm={(note) => {
        if (!pending) return;
        resolve.mutate(
          { reportId: pending.report.id, input: { resolution: pending.resolution, note } },
          {
            onSuccess: () => {
              toast({
                tone: 'info',
                message: remove
                  ? `Retiraste “${pending.report.image.title}”.`
                  : 'Denuncia descartada.',
              });
              onClose();
            },
          },
        );
      }}
    >
      {pending && (
        <p>
          {remove
            ? `“${pending.report.image.title}” deja de verse en el sitio, también para quienes la compraron. Las otras denuncias abiertas de esta foto se cierran.`
            : `La foto “${pending.report.image.title}” sigue publicada y la denuncia se cierra.`}
        </p>
      )}
    </NoteDialog>
  );
}
