# Reporte de testing — rediseño con movimiento (Fase 4/5)

Seis agentes revisaron la web en paralelo, cada uno desde un ángulo: **Funcional E2E**,
**Responsive/Visual** (375 / 768 / 1280 / 1920), **Accesibilidad** (axe-core + teclado),
**Rendimiento** (Lighthouse + bundle), **Animaciones** y **Errores y casos borde**.
Acá están todos los hallazgos juntos, ordenados por gravedad, con el estado de cada uno.

Estado: ✅ resuelto · ⏳ pendiente · ➖ descartado (con motivo)

Verificación después de los arreglos: `pnpm check` en verde (formato, lint, tipos, 29 + 77 + 254
tests), build de producción sin errores y capturas en escritorio y celular sin errores de consola.

## Gravedad alta

| #   | Problema                                                                                                                                                                      | Dónde                                                                                       | Agente                             | Arreglo                                                                                                                                                    | Estado |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- | ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| A1  | El escalonado no escalonaba: el `delay: 0` explícito de cada hijo pisaba el `delayChildren` del padre y todo entraba junto                                                    | `lib/motion.ts`                                                                             | Animaciones                        | `transition()` solo agrega `delay` si es > 0; `stagger()` usa `delayChildren` como función con tope de 0,3 s                                               | ✅     |
| A2  | Elementos de lista invisibles: `StaggerList` revelaba la lista entera al asomar el primer elemento; en celular (lista larga) y con "Ver más" los nuevos quedaban en opacity 0 | `components/motion/Reveal.tsx`, `HomePage.tsx`                                              | Funcional, Responsive, Animaciones | Se quitó `StaggerList`; cada `StaggerItem` observa su propia visibilidad y escalona por columna (`index % columns`)                                        | ✅     |
| A3  | LCP del inicio retrasado: el titular (elemento más grande) arrancaba invisible y subía con animación                                                                          | `pages/HomePage.tsx`                                                                        | Rendimiento                        | El `h1` se pinta de entrada; solo animan texto, botones y planilla                                                                                         | ✅     |
| A4  | Bundle inicial de ~1 MB: motion completo, todas las pantallas en el chunk principal y React de desarrollo empaquetado por `NODE_ENV=development` en `.env`                    | `main.tsx`, `router.tsx`, `.env.example`                                                    | Rendimiento                        | `LazyMotion` + `m` (features en chunk aparte), rutas privadas y de auth con `lazy`, `NODE_ENV` fuera de `.env.example`. Chunk principal: 1.005 kB → 624 kB | ✅     |
| A5  | Desborde horizontal en celular con nombres/bios/handles largos (la página entera se corría)                                                                                   | `HomePage.tsx` (grilla de fotógrafos), `CreatorProfilePage.tsx` (bio, handle), `Layout.tsx` | Responsive, Bordes                 | `grid-cols-1` + `min-w-0`, `truncate` en tarjeta, `overflow-wrap:anywhere` en bio y metadatos, `break-all` en handle                                       | ✅     |
| A6  | El foco se perdía al body: botones con `pending` (se deshabilitaban) y flechas del visor en la primera/última foto                                                            | `components/ui/Button.tsx`, `features/images/PhotoViewer.tsx`                               | Accesibilidad                      | `aria-disabled` en lugar de `disabled`; el click/envío se ignora mientras está pendiente                                                                   | ✅     |
| A7  | Con la API caída, las rutas privadas mandaban al login como si no hubiera sesión                                                                                              | `features/auth/RequireAuth.tsx`                                                             | Bordes                             | Si `/me` falla se muestra `ErrorState` con "Reintentar"; solo `user: null` redirige                                                                        | ✅     |

## Gravedad media

| #   | Problema                                                                                                                                                   | Dónde                                                                      | Agente                   | Arreglo                                                                                           | Estado |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- | ------------------------ | ------------------------------------------------------------------------------------------------- | ------ |
| M1  | CLS en el perfil: el spinner ocupaba poco y el pie subía para después saltar                                                                               | `pages/CreatorProfilePage.tsx`                                             | Rendimiento              | `ProfileSkeleton` con la geometría de tapa + grilla; la galería se pide en paralelo con el perfil | ✅     |
| M2  | La portada del perfil (LCP) se pedía con prioridad normal                                                                                                  | `CreatorProfilePage.tsx`                                                   | Rendimiento              | `fetchPriority="high"`                                                                            | ✅     |
| M3  | Tildes de mayúsculas (Á, Ó) cortadas por el recorte del renglón animado y por `truncate` con interlínea 0,88                                               | `CreatorProfilePage.tsx`, `HomePage.tsx`                                   | Responsive, Animaciones  | Relleno arriba/abajo compensado con márgenes negativos; interlínea 1,1 en la tarjeta              | ✅     |
| M4  | Pantallas de ingreso/registro: en 1920 el formulario quedaba pegado al borde y desalineado del encabezado; en celular la banda azul ocupaba media pantalla | `features/auth/AuthShell.tsx`                                              | Responsive               | Columnas alineadas con el contenedor de 1400 px (`--gutter`); en celular la banda toma su alto    | ✅     |
| M5  | La grilla de fotos escalonaba como si siempre hubiera 4 columnas                                                                                           | `features/images/PhotoGrid.tsx`                                            | Animaciones              | `useGridColumns` con los cortes reales (2 / 3 / 4)                                                | ✅     |
| M6  | El encabezado fijo tapaba el foco y los anclas (`/#fotografos`)                                                                                            | `index.css`, `HomePage.tsx`                                                | Accesibilidad, Funcional | `scroll-padding-top: 5rem`; el ancla espera a que cargue la lista                                 | ✅     |
| M7  | `?foto=` con error de red decía "No encontramos esa foto"                                                                                                  | `CreatorProfilePage.tsx`                                                   | Bordes                   | Ese texto solo para 404; otros errores muestran el mensaje real y "Reintentar"                    | ✅     |
| M8  | Errores de billetera y paquetes sin forma de reintentar                                                                                                    | `pages/WalletPage.tsx`, `features/unlock/UnlockDialog.tsx`                 | Bordes                   | `ErrorState` con "Reintentar"                                                                     | ✅     |
| M9  | Errores de servidor viejos quedaban visibles al corregir el formulario; el foco no iba al primer campo inválido                                            | `LoginPage.tsx`, `RegisterPage.tsx`, `PasswordSection.tsx`, `lib/forms.ts` | Accesibilidad, Bordes    | `mutation.reset()` + `focusFirstInvalid()`                                                        | ✅     |
| M10 | Título largo en el visor se cortaba en una línea sin poder leerse                                                                                          | `PhotoViewer.tsx`                                                          | Bordes                   | `line-clamp-2` + corte de palabras largas                                                         | ✅     |
| M11 | Mensaje de validación en inglés al pasar el largo máximo de contraseña en el login                                                                         | `packages/shared/src/schemas/auth.ts`                                      | Bordes                   | Mensaje en español (sin cambiar la regla)                                                         | ✅     |

## Gravedad baja

| #   | Problema                                                                                 | Dónde                                               | Agente        | Arreglo                                                                                                                                                                                            | Estado |
| --- | ---------------------------------------------------------------------------------------- | --------------------------------------------------- | ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| B1  | La barra de progreso usaba resorte aun con reduced motion                                | `components/motion/ScrollProgress.tsx`              | Animaciones   | Con reduced motion sigue a `scrollYProgress` directo                                                                                                                                               | ✅     |
| B2  | Entrada del encabezado algo lenta (480 ms) en cada carga                                 | `layouts/RootLayout.tsx`                            | Animaciones   | 320 ms                                                                                                                                                                                             | ✅     |
| B3  | Al imprimir quedaban ocultos los bloques que nunca entraron en pantalla                  | `index.css`                                         | Animaciones   | `@media print` fuerza opacity 1 y sin transform                                                                                                                                                    | ✅     |
| B4  | La grilla animaba `filter` (fuera de la regla transform/opacity)                         | `PhotoGrid.tsx`                                     | Animaciones   | Solo `transform`                                                                                                                                                                                   | ✅     |
| B5  | El saldo volvía a contar desde 0 cada vez que se entraba a la billetera; "−0" en ventas  | `CountUp.tsx`, `WalletPage.tsx`, `SalesSummary.tsx` | Animaciones   | `CountUp` recuerda el último valor por `id`; sin signo para 0                                                                                                                                      | ✅     |
| B6  | "Nº08de 8" sin espacio en el visor                                                       | `PhotoViewer.tsx`                                   | Responsive    | Espacio explícito                                                                                                                                                                                  | ✅     |
| B7  | "Saltar al contenido" no movía el foco al `main`                                         | `RootLayout.tsx`                                    | Accesibilidad | `tabIndex={-1}` en `main`                                                                                                                                                                          | ✅     |
| B8  | Chunk principal todavía > 500 kB (aviso de Vite): 623 kB / 196 kB gzip                   | build web                                           | Rendimiento   | Inicio y perfil siguen síncronos a propósito (son la entrada pública). Lo más pesado que queda es zod, que valida cada respuesta de la API; sacarlo implica cambiar cómo se validan las respuestas | ⏳     |
| B9  | Etiquetas accesibles que no coinciden exactamente con el texto visible en algunos íconos | varios                                              | Accesibilidad | Revisar caso por caso con diseño                                                                                                                                                                   | ⏳     |

## Segunda ronda (confirmación)

Se relanzaron los 6 agentes. Terminaron **Animaciones** y **Rendimiento**; los otros cuatro
(Funcional, Responsive, Accesibilidad, Errores) se detuvieron antes de informar por el límite de
uso, y después el servidor de desarrollo se cerró por falta de memoria. Sus arreglos están
cubiertos por los tests y por capturas, pero falta que esos agentes los confirmen.

**Rendimiento** (build de producción, Lighthouse):

| Página                      | Perf antes → después     | LCP                          | TBT                 | CLS           |
| --------------------------- | ------------------------ | ---------------------------- | ------------------- | ------------- |
| Inicio, móvil               | 90–92 → **93**           | 3,0 s (render en el cliente) | 180–220 → 80–140 ms | 0,01 → **0**  |
| Perfil, móvil               | 83–84 → **98**           | 2,9 → **2,3 s**              | 60–70 → 30–40 ms    | 0,232 → **0** |
| Inicio / perfil, escritorio | 100 / 99 → **100 / 100** | 0,6–0,7 s                    | 0                   | **0**         |

Accesibilidad 100 en todas. React en build de producción, motion-features y rutas privadas en
chunks aparte.

**Animaciones:** escalonado ✅, columnas reales y "Ver más" ✅, sin errores de LazyMotion strict ✅,
saldo que no recuenta ✅, solo transform/opacity ✅, impresión ✅.

Hallazgos nuevos de esta ronda:

| #   | Problema                                                                                    | Gravedad | Arreglo                                                                                            | Estado |
| --- | ------------------------------------------------------------------------------------------- | -------- | -------------------------------------------------------------------------------------------------- | ------ |
| R1  | Con reduced motion los fundidos y demoras seguían (la tercera fila del hero aparecía a 1 s) | media    | `useEntrance()` en `lib/motion.ts`: con reduced motion `initial={false}`, todo aparece en su lugar | ✅     |
| R2  | El nombre del perfil seguía animándose y era el LCP en escritorio (1,1 s)                   | baja     | Se pinta quieto, igual que el titular del inicio                                                   | ✅     |
| R3  | Todas las miniaturas con `loading="lazy"`: en celular la primera era el LCP                 | baja     | La primera fila (según columnas) se pide sin lazy                                                  | ✅     |
| R4  | Escalonados anidados sumaban hasta 0,37 s en la planilla del hero                           | baja     | Filas a 50 ms                                                                                      | ✅     |
| R5  | `transition-colors` en `Field`, `UploadPanel` y `UnlockDialog` (fuera de transform/opacity) | baja     | Quitado: el cambio de color es instantáneo                                                         | ✅     |
| R6  | La regla CSS de reduced motion creaba transiciones de 1 ms en todas las propiedades         | baja     | `transition: none` con reduced motion                                                              | ✅     |
| R7  | `@app/shared` sin `sideEffects: false`                                                      | baja     | Agregado (ahorro mínimo: zod se usa igual)                                                         | ✅     |

## Notas

- No se tocó lógica de negocio, rutas de la API ni estructura de datos. El único cambio en
  `packages/shared` es el texto de un mensaje de validación.
- Los agentes crearon cuentas y fotógrafos de prueba en la base local (nombres "largo-…",
  "Fotógrafo E2E", "Funcional QA"); no afectan a otra base.
