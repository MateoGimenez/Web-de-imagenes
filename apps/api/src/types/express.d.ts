import type { AuthContext } from '../modules/auth/auth-context.js';

declare global {
  namespace Express {
    interface Request {
      /** Presente solo si hay una sesión válida (lo carga el middleware de sesión). */
      auth?: AuthContext;
    }
  }
}

export {};
