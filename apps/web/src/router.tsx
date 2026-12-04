import type { ComponentType } from 'react';
import { createBrowserRouter } from 'react-router';
import { PageLoading } from './components/ui/States';
import { RequireAdmin } from './features/auth/RequireAdmin';
import { RequireAuth } from './features/auth/RequireAuth';
import { RootLayout } from './layouts/RootLayout';
import { AlbumPage } from './pages/AlbumPage';
import { CreatorProfilePage } from './pages/CreatorProfilePage';
import { HomePage } from './pages/HomePage';
import { NotFoundPage } from './pages/NotFoundPage';
import { RouteErrorPage } from './pages/RouteErrorPage';

/**
 * Pantalla que se descarga aparte: quien entra al inicio o a un perfil (las páginas públicas,
 * que se cargan síncronas) no baja el código de la billetera, el panel ni los formularios.
 */
function lazyPage(load: () => Promise<ComponentType>) {
  return {
    lazy: async () => ({ Component: await load() }),
    HydrateFallback: PageLoading,
  };
}

export const router = createBrowserRouter([
  {
    path: '/',
    element: <RootLayout />,
    errorElement: <RouteErrorPage />,
    children: [
      { index: true, element: <HomePage /> },
      {
        path: 'ingresar',
        ...lazyPage(async () => (await import('./pages/auth/LoginPage')).LoginPage),
      },
      {
        path: 'registro',
        ...lazyPage(async () => (await import('./pages/auth/RegisterPage')).RegisterPage),
      },
      {
        path: 'verificar-email',
        ...lazyPage(async () => (await import('./pages/auth/VerifyEmailPage')).VerifyEmailPage),
      },
      {
        path: 'recuperar-clave',
        ...lazyPage(
          async () => (await import('./pages/auth/ForgotPasswordPage')).ForgotPasswordPage,
        ),
      },
      {
        path: 'restablecer-clave',
        ...lazyPage(async () => (await import('./pages/auth/ResetPasswordPage')).ResetPasswordPage),
      },
      { path: 'c/:handle', element: <CreatorProfilePage /> },
      // Cada evento es una entrada pública (se comparte su enlace): se carga síncrono.
      { path: 'eventos/:slug', element: <AlbumPage /> },
      {
        element: <RequireAuth />,
        children: [
          {
            path: 'cuenta',
            ...lazyPage(async () => (await import('./pages/AccountPage')).AccountPage),
          },
          {
            path: 'billetera',
            ...lazyPage(async () => (await import('./pages/WalletPage')).WalletPage),
          },
          {
            path: 'mis-fotos',
            ...lazyPage(async () => (await import('./pages/MyPhotosPage')).MyPhotosPage),
          },
          {
            path: 'creador',
            ...lazyPage(
              async () => (await import('./pages/CreatorDashboardPage')).CreatorDashboardPage,
            ),
          },
          {
            path: 'pagos/prueba/:purchaseId',
            ...lazyPage(async () => (await import('./pages/MockCheckoutPage')).MockCheckoutPage),
          },
          {
            path: 'pagos/transferencia/:purchaseId',
            ...lazyPage(
              async () => (await import('./pages/TransferCheckoutPage')).TransferCheckoutPage,
            ),
          },
          {
            path: 'pagos/resultado/:purchaseId',
            ...lazyPage(async () => (await import('./pages/PaymentResultPage')).PaymentResultPage),
          },
          {
            element: <RequireAdmin />,
            children: [
              {
                path: 'admin',
                // El panel se descarga aparte: el público nunca baja ese código.
                ...lazyPage(async () => (await import('./pages/AdminPage')).AdminPage),
              },
            ],
          },
        ],
      },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]);
