// Pone el tema antes de la primera pintura (sin destello claro en modo oscuro). Es un archivo
// aparte y no un <script> en línea: la Content-Security-Policy solo permite script-src 'self'.
// La misma lógica vive en src/lib/theme.ts (clave y valores tienen que coincidir).
(function () {
  var stored = null;
  try {
    stored = localStorage.getItem('theme');
  } catch (e) {
    // Sin almacenamiento (modo privado estricto): se sigue al sistema.
  }
  var dark =
    stored === 'dark' ||
    (stored !== 'light' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
})();
