import { createBrowserRouter } from 'react-router';
import { RequireAdmin } from './features/auth/RequireAdmin';
import { RequireAuth } from './features/auth/RequireAuth';
import { RootLayout } from './layouts/RootLayout';
import { AccountPage } from './pages/AccountPage';
import { CreatorDashboardPage } from './pages/CreatorDashboardPage';
import { CreatorProfilePage } from './pages/CreatorProfilePage';
import { ForgotPasswordPage } from './pages/auth/ForgotPasswordPage';
import { LoginPage } from './pages/auth/LoginPage';
import { RegisterPage } from './pages/auth/RegisterPage';
import { ResetPasswordPage } from './pages/auth/ResetPasswordPage';
import { VerifyEmailPage } from './pages/auth/VerifyEmailPage';
import { HomePage } from './pages/HomePage';
import { MockCheckoutPage } from './pages/MockCheckoutPage';
import { MyPhotosPage } from './pages/MyPhotosPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { PaymentResultPage } from './pages/PaymentResultPage';
import { RouteErrorPage } from './pages/RouteErrorPage';
import { WalletPage } from './pages/WalletPage';

export const router = createBrowserRouter([
  {
    path: '/',
    element: <RootLayout />,
    errorElement: <RouteErrorPage />,
    children: [
      { index: true, element: <HomePage /> },
      { path: 'ingresar', element: <LoginPage /> },
      { path: 'registro', element: <RegisterPage /> },
      { path: 'verificar-email', element: <VerifyEmailPage /> },
      { path: 'recuperar-clave', element: <ForgotPasswordPage /> },
      { path: 'restablecer-clave', element: <ResetPasswordPage /> },
      { path: 'c/:handle', element: <CreatorProfilePage /> },
      {
        element: <RequireAuth />,
        children: [
          { path: 'cuenta', element: <AccountPage /> },
          { path: 'billetera', element: <WalletPage /> },
          { path: 'mis-fotos', element: <MyPhotosPage /> },
          { path: 'creador', element: <CreatorDashboardPage /> },
          { path: 'pagos/prueba/:purchaseId', element: <MockCheckoutPage /> },
          { path: 'pagos/resultado/:purchaseId', element: <PaymentResultPage /> },
          {
            element: <RequireAdmin />,
            children: [
              {
                path: 'admin',
                // El panel se descarga aparte: el público nunca baja ese código.
                lazy: async () => ({ Component: (await import('./pages/AdminPage')).AdminPage }),
              },
            ],
          },
        ],
      },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]);
