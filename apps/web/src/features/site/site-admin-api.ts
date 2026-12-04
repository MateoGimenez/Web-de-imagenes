import {
  apiErrorSchema,
  csrfResponseSchema,
  type SiteImage,
  type SiteImageSlot,
  siteImageListSchema,
  siteImageResponseSchema,
  type UpdateSiteImageInput,
  type UpdateSiteSettingsInput,
  updateSiteSettingsInputSchema,
} from '@app/shared';
import { ApiError, apiRequest } from '../../lib/api-client';

const imagePath = (id: string) => `/creator/site/images/${encodeURIComponent(id)}`;

interface XhrResult {
  status: number;
  body: unknown;
}

/**
 * Subida con XMLHttpRequest: fetch todavía no informa el avance de la subida, y una foto grande
 * por 4G tarda lo suficiente como para que la barra de progreso haga falta.
 */
function sendWithProgress(
  form: FormData,
  token: string,
  onProgress: (fraction: number) => void,
): Promise<XhrResult> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/creator/site/images');
    xhr.withCredentials = true;
    xhr.responseType = 'json';
    xhr.setRequestHeader('Accept', 'application/json');
    xhr.setRequestHeader('X-CSRF-Token', token);
    xhr.upload.addEventListener('progress', (event) => {
      if (event.lengthComputable) onProgress(event.loaded / event.total);
    });
    xhr.addEventListener('load', () => {
      resolve({ status: xhr.status, body: xhr.response as unknown });
    });
    xhr.addEventListener('error', () => {
      reject(new Error('network'));
    });
    xhr.addEventListener('abort', () => {
      reject(new Error('abort'));
    });
    xhr.send(form);
  });
}

async function csrfToken(): Promise<string> {
  const res = await fetch('/api/auth/csrf', { credentials: 'include' });
  return csrfResponseSchema.parse(await res.json()).csrfToken;
}

function toApiError({ status, body }: XhrResult): ApiError {
  const parsed = apiErrorSchema.safeParse(body);
  return parsed.success
    ? new ApiError(status, parsed.data.error.code, parsed.data.error.message)
    : new ApiError(status, 'UNKNOWN', 'Algo salió mal. Probá de nuevo.');
}

export interface SiteImageUpload {
  slot: SiteImageSlot;
  alt: string;
  label: string;
  file: File;
}

/** Fotos de la web (panel del dueño > Tu web). */
export const siteAdminApi = {
  images: () => apiRequest('/creator/site/images', { schema: siteImageListSchema }),

  async upload(
    { slot, alt, label, file }: SiteImageUpload,
    onProgress: (fraction: number) => void,
  ): Promise<SiteImage> {
    const form = new FormData();
    form.set('slot', slot);
    form.set('alt', alt.trim());
    if (label.trim()) form.set('label', label.trim());
    form.set('file', file);

    let result = await sendWithProgress(form, await csrfToken(), onProgress);
    // Si el token venció entre que se pidió y se usó, se pide otro y se reintenta una vez.
    if (result.status === 403 && toApiError(result).code === 'CSRF_INVALID') {
      onProgress(0);
      result = await sendWithProgress(form, await csrfToken(), onProgress);
    }
    if (result.status < 200 || result.status >= 300) throw toApiError(result);
    return siteImageResponseSchema.parse(result.body).image;
  },

  update: (id: string, input: UpdateSiteImageInput) =>
    apiRequest(imagePath(id), { method: 'PATCH', body: input, schema: siteImageResponseSchema }),

  remove: (id: string) => apiRequest(imagePath(id), { method: 'DELETE' }),

  saveSettings: (input: UpdateSiteSettingsInput) =>
    apiRequest('/creator/site/settings', {
      method: 'PUT',
      body: input,
      schema: updateSiteSettingsInputSchema,
    }),
};
