import {
  type ActivateCreatorInput,
  type ForgotPasswordInput,
  type LoginInput,
  meResponseSchema,
  messageResponseSchema,
  type RegisterInput,
  type ResetPasswordInput,
} from '@app/shared';
import { apiRequest } from '../../lib/api-client';

export const authApi = {
  me: () => apiRequest('/auth/me', { schema: meResponseSchema }),

  login: (input: LoginInput) =>
    apiRequest('/auth/login', { method: 'POST', body: input, schema: meResponseSchema }),

  register: (input: RegisterInput) =>
    apiRequest('/auth/register', { method: 'POST', body: input, schema: messageResponseSchema }),

  logout: () => apiRequest('/auth/logout', { method: 'POST' }),

  verifyEmail: (token: string) =>
    apiRequest('/auth/verify-email', {
      method: 'POST',
      body: { token },
      schema: messageResponseSchema,
    }),

  resendVerification: () =>
    apiRequest('/auth/resend-verification', { method: 'POST', schema: messageResponseSchema }),

  forgotPassword: (input: ForgotPasswordInput) =>
    apiRequest('/auth/forgot-password', {
      method: 'POST',
      body: input,
      schema: messageResponseSchema,
    }),

  resetPassword: (input: ResetPasswordInput) =>
    apiRequest('/auth/reset-password', {
      method: 'POST',
      body: input,
      schema: messageResponseSchema,
    }),

  activateCreator: (input: ActivateCreatorInput) =>
    apiRequest('/creator/activate', { method: 'POST', body: input, schema: meResponseSchema }),
};
