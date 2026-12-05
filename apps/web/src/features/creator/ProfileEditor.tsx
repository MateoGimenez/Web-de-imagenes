import { type PublicCreator, updateCreatorProfileInputSchema } from '@app/shared';
import { ImageUp } from 'lucide-react';
import { type SubmitEvent, useId, useState } from 'react';
import { Button, ButtonLink } from '../../components/ui/Button';
import { TextArea, TextField } from '../../components/ui/Field';
import { Notice } from '../../components/ui/Notice';
import { ErrorState, Loading } from '../../components/ui/States';
import { useToast } from '../../components/ui/toast-context';
import { errorMessage } from '../../lib/api-client';
import { type FieldErrors, parseValues } from '../../lib/forms';
import { useCreator, useUpdateProfile, useUploadProfileImage } from '../images/use-images';
import { validateImageFile } from './upload-file';

const BIO_MAX = 500;

/** Edición del perfil público: portada, avatar, nombre y descripción. */
export function ProfileEditor({ handle }: { handle: string }) {
  const creator = useCreator(handle);

  if (creator.isPending) return <Loading />;
  if (creator.isError) {
    return (
      <ErrorState message={errorMessage(creator.error)} onRetry={() => void creator.refetch()} />
    );
  }
  const profile = creator.data.creator;

  return (
    <div className="space-y-10">
      <ImagesEditor profile={profile} />
      <DetailsForm key={profile.displayName + (profile.bio ?? '')} profile={profile} />
      <ButtonLink to={`/c/${profile.handle}`} variant="outline">
        Ver cómo queda mi perfil
      </ButtonLink>
    </div>
  );
}

function ImagesEditor({ profile }: { profile: PublicCreator }) {
  return (
    <section aria-labelledby="imagenes-perfil" className="space-y-4">
      <h2 id="imagenes-perfil" className="text-[1.35rem] display">
        Portada y avatar
      </h2>
      <div className="grid gap-6 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <ImagePicker
          kind="cover"
          label="Portada"
          hint="Horizontal, se ve arriba de tu perfil. Ideal 1600 × 530 o más."
          currentUrl={profile.coverUrl}
        />
        <ImagePicker
          kind="avatar"
          label="Avatar"
          hint="Cuadrado. Tu cara o tu logo."
          currentUrl={profile.avatarUrl}
        />
      </div>
    </section>
  );
}

function ImagePicker({
  kind,
  label,
  hint,
  currentUrl,
}: {
  kind: 'avatar' | 'cover';
  label: string;
  hint: string;
  currentUrl: string | null;
}) {
  const upload = useUploadProfileImage();
  const toast = useToast();
  const inputId = useId();
  const [error, setError] = useState<string | null>(null);

  return (
    <div className="space-y-2">
      <p className="font-semibold">{label}</p>
      <div
        className={`relative overflow-hidden border border-line bg-paper-sunken ${kind === 'cover' ? 'aspect-[3/1]' : 'aspect-square max-w-48'}`}
      >
        {currentUrl ? (
          <img src={currentUrl} alt={`${label} actual`} className="size-full object-cover" />
        ) : (
          <span className="absolute inset-0 grid place-items-center text-xl display text-ink-muted">
            Sin {label.toLowerCase()}
          </span>
        )}
        {upload.isPending && (
          <span
            role="status"
            className="absolute inset-0 grid place-items-center bg-night/60 font-semibold text-snow"
          >
            Subiendo…
          </span>
        )}
      </div>
      <p className="text-sm text-ink-soft">{hint}</p>
      <label
        htmlFor={inputId}
        className="inline-flex h-9 cursor-pointer items-center gap-2 border border-line px-3 text-sm font-semibold hover:bg-ink hover:text-paper has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-club"
      >
        <ImageUp aria-hidden className="size-4" />
        {currentUrl ? `Cambiar ${label.toLowerCase()}` : `Subir ${label.toLowerCase()}`}
        <input
          id={inputId}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          disabled={upload.isPending}
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (!file) return;
            const problem = validateImageFile(file);
            setError(problem);
            if (problem) return;
            upload.mutate(
              { kind, file },
              {
                onSuccess: () => {
                  toast({ message: `${label} actualizada.` });
                },
              },
            );
          }}
        />
      </label>
      {(error ?? upload.error) && (
        <Notice tone="error">{error ?? errorMessage(upload.error)}</Notice>
      )}
    </div>
  );
}

function DetailsForm({ profile }: { profile: PublicCreator }) {
  const update = useUpdateProfile();
  const toast = useToast();
  const [bio, setBio] = useState(profile.bio ?? '');
  const [errors, setErrors] = useState<FieldErrors>({});

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const parsed = parseValues(updateCreatorProfileInputSchema, {
      displayName: form.get('displayName'),
      bio: bio.trim() === '' ? null : bio,
    });
    setErrors(parsed.ok ? {} : parsed.errors);
    if (!parsed.ok) return;
    update.mutate(parsed.data, {
      onSuccess: () => {
        toast({ message: 'Perfil actualizado.' });
      },
    });
  }

  return (
    <section aria-labelledby="datos-perfil" className="space-y-4">
      <h2 id="datos-perfil" className="text-[1.35rem] display">
        Nombre y descripción
      </h2>
      <form onSubmit={handleSubmit} noValidate className="max-w-xl space-y-5">
        <TextField
          name="displayName"
          label="Nombre público"
          defaultValue={profile.displayName}
          maxLength={60}
          error={errors.displayName}
        />
        <TextArea
          name="bio"
          label="Descripción"
          hint="Qué fotografiás, dónde, cómo contactarte."
          rows={4}
          value={bio}
          onChange={(event) => {
            setBio(event.target.value);
          }}
          count={{ current: bio.length, max: BIO_MAX }}
          error={errors.bio}
        />
        <p className="text-sm text-ink-soft">
          Tu usuario (@{profile.handle}) no se puede cambiar: es el enlace de tu perfil.
        </p>
        {update.isError && <Notice tone="error">{errorMessage(update.error)}</Notice>}
        <Button type="submit" pending={update.isPending} pendingLabel="Guardando…">
          Guardar perfil
        </Button>
      </form>
    </section>
  );
}
