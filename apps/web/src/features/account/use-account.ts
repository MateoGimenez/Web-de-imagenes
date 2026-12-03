import {
  type ChangePasswordInput,
  messageResponseSchema,
  revokeSessionsResponseSchema,
  sessionListResponseSchema,
} from '@app/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '../../lib/api-client';

const SESSIONS_KEY = ['auth', 'sessions'] as const;

export const accountApi = {
  changePassword: (input: ChangePasswordInput) =>
    apiRequest('/auth/change-password', {
      method: 'POST',
      body: input,
      schema: messageResponseSchema,
    }),
  sessions: () => apiRequest('/auth/sessions', { schema: sessionListResponseSchema }),
  revokeSession: (id: string) =>
    apiRequest(`/auth/sessions/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  revokeOthers: () =>
    apiRequest('/auth/sessions/revoke-others', {
      method: 'POST',
      schema: revokeSessionsResponseSchema,
    }),
};

/** Invalida la lista de sesiones al terminar (todas estas acciones la cambian). */
function useRefreshSessions() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: SESSIONS_KEY });
}

export function useSessions() {
  return useQuery({ queryKey: SESSIONS_KEY, queryFn: accountApi.sessions });
}

export function useChangePassword() {
  const refresh = useRefreshSessions();
  return useMutation({ mutationFn: accountApi.changePassword, onSuccess: refresh });
}

export function useRevokeSession() {
  const refresh = useRefreshSessions();
  return useMutation({ mutationFn: accountApi.revokeSession, onSettled: refresh });
}

export function useRevokeOtherSessions() {
  const refresh = useRefreshSessions();
  return useMutation({ mutationFn: accountApi.revokeOthers, onSuccess: refresh });
}
