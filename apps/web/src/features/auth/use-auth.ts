import type { MeResponse } from '@app/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { authApi } from './auth-api';

const ME_KEY = ['auth', 'me'] as const;

/** Usuario logueado (o null). */
export function useMe() {
  return useQuery({ queryKey: ME_KEY, queryFn: authApi.me, staleTime: 60_000 });
}

/** Actualiza el usuario en caché con la respuesta del servidor (sin otro pedido). */
function useSetMe() {
  const queryClient = useQueryClient();
  return (data: MeResponse) => {
    queryClient.setQueryData(ME_KEY, data);
  };
}

export function useLogin() {
  const setMe = useSetMe();
  return useMutation({ mutationFn: authApi.login, onSuccess: setMe });
}

export function useRegister() {
  return useMutation({ mutationFn: authApi.register });
}

export function useLogout() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: authApi.logout,
    onSuccess: () => {
      // Al salir se descarta todo lo cacheado del usuario anterior.
      queryClient.clear();
      queryClient.setQueryData(ME_KEY, { user: null });
    },
  });
}

export function useVerifyEmail() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: authApi.verifyEmail,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ME_KEY }),
  });
}

export function useResendVerification() {
  return useMutation({ mutationFn: authApi.resendVerification });
}

export function useForgotPassword() {
  return useMutation({ mutationFn: authApi.forgotPassword });
}

export function useResetPassword() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: authApi.resetPassword,
    // El servidor cierra todas las sesiones al cambiar la contraseña.
    onSuccess: () => {
      queryClient.setQueryData(ME_KEY, { user: null });
    },
  });
}

export function useActivateCreator() {
  const setMe = useSetMe();
  return useMutation({ mutationFn: authApi.activateCreator, onSuccess: setMe });
}
