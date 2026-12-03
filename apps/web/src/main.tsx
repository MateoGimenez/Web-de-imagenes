import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { LazyMotion, MotionConfig } from 'motion/react';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router';
import { ToastProvider } from './components/ui/Toaster';
import { installGlobalErrorReporting } from './lib/error-reporting';
import { router } from './router';
import './index.css';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 30_000, retry: 1, refetchOnWindowFocus: false },
  },
});

installGlobalErrorReporting();

const loadMotionFeatures = () => import('./lib/motion-features').then((mod) => mod.default);

const rootElement = document.getElementById('root');
if (!rootElement) throw new Error('No se encontró el elemento #root');

createRoot(rootElement).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        {/* Con "reducir movimiento" activo, las animaciones quedan en fundidos sin desplazamiento. */}
        <MotionConfig reducedMotion="user">
          {/* Las funciones de animación bajan aparte; `strict` impide usar `motion.*` (completo). */}
          <LazyMotion features={loadMotionFeatures} strict>
            <RouterProvider router={router} />
          </LazyMotion>
        </MotionConfig>
      </ToastProvider>
    </QueryClientProvider>
  </StrictMode>,
);
