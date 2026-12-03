import { createReportInputSchema, REPORT_REASONS, type ReportReason } from '@app/shared';
import { type SubmitEvent, useState } from 'react';
import { Button } from '../../components/ui/Button';
import { Dialog } from '../../components/ui/Dialog';
import { TextArea } from '../../components/ui/Field';
import { Notice } from '../../components/ui/Notice';
import { useToast } from '../../components/ui/toast-context';
import { errorMessage } from '../../lib/api-client';
import { type FieldErrors, parseValues } from '../../lib/forms';
import { REPORT_REASON_LABELS } from '../admin/labels';
import { useReportImage } from './use-images';

const DETAILS_MAX = 1000;

interface ReportDialogProps {
  image: { id: string; title: string } | null;
  onClose: () => void;
}

/** Denunciar una foto: elegir un motivo y, si se quiere, explicar. La revisa el equipo. */
export function ReportDialog({ image, onClose }: ReportDialogProps) {
  return (
    <Dialog open={image !== null} onClose={onClose} title="Denunciar foto" size="md">
      {image && <ReportForm key={image.id} image={image} onClose={onClose} />}
    </Dialog>
  );
}

function ReportForm({
  image,
  onClose,
}: {
  image: { id: string; title: string };
  onClose: () => void;
}) {
  const report = useReportImage();
  const toast = useToast();
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [details, setDetails] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = parseValues(createReportInputSchema, { reason: reason ?? undefined, details });
    if (!result.ok) {
      setErrors({ ...result.errors, ...(result.errors.reason && { reason: 'Elegí un motivo' }) });
      return;
    }
    setErrors({});
    report.mutate(
      { imageId: image.id, input: result.data },
      {
        onSuccess: ({ message }) => {
          toast({ tone: 'info', message });
          onClose();
        },
      },
    );
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-5">
      <p>
        ¿Qué pasa con “{image.title}”? La denuncia la revisa el equipo del sitio; el fotógrafo no ve
        quién la hizo.
      </p>
      <fieldset
        className="space-y-1"
        aria-describedby={errors.reason ? 'report-reason-error' : undefined}
      >
        <legend className="mb-1.5 text-sm font-semibold">Motivo</legend>
        {REPORT_REASONS.map((value) => (
          <label
            key={value}
            className="flex cursor-pointer items-center gap-3 border-2 border-transparent px-2 py-2 hover:bg-paper-sunken has-checked:border-ink has-focus-visible:outline-3 has-focus-visible:outline-club"
          >
            <input
              type="radio"
              name="reason"
              value={value}
              checked={reason === value}
              onChange={() => {
                setReason(value);
              }}
              className="size-4 accent-club"
            />
            <span className="font-medium">{REPORT_REASON_LABELS[value]}</span>
          </label>
        ))}
        {errors.reason && (
          <p id="report-reason-error" className="text-sm font-medium text-danger">
            {errors.reason}
          </p>
        )}
      </fieldset>
      <TextArea
        name="details"
        label="Contanos más (opcional)"
        hint="Por ejemplo: quién aparece, o dónde está publicada la foto original."
        value={details}
        onChange={(event) => {
          setDetails(event.target.value);
        }}
        maxLength={DETAILS_MAX}
        count={{ current: details.length, max: DETAILS_MAX }}
        error={errors.details}
      />
      {report.isError && <Notice tone="error">{errorMessage(report.error)}</Notice>}
      <div className="flex flex-wrap gap-3">
        <Button type="submit" pending={report.isPending} pendingLabel="Enviando…">
          Enviar denuncia
        </Button>
        <Button variant="ghost" onClick={onClose}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}
