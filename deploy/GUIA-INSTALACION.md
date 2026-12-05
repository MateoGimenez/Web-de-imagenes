# Guía de instalación: la web andando sin costo fijo

Esta guía es para dejar la web publicada para un cliente (el fotógrafo) usando solo planes
gratis. Está escrita para seguirla en orden, de punta a punta. Los detalles técnicos de cada
pieza están en el [README](../README.md); acá va el camino.

> Los límites de los planes gratis cambian: confirmalos al crear cada cuenta.

---

## La regla de oro: todo a nombre del cliente

Todas las cuentas se crean **a nombre del fotógrafo, con su email y su tarjeta**. Vos lo
acompañás, pero las contraseñas, las tarjetas y los códigos de verificación los carga él.

- Mercado Pago tiene que ser suyo sí o sí: la plata de las ventas le llega a él.
- Si algún día pasa un límite gratis (por ejemplo, más de 10 GB de fotos), el gasto le llega
  a él, no a vos. Son centavos de dólar por mes.
- Vos cobrás la instalación y, si querés, un mantenimiento mensual.

Al terminar, pedile que te comparta acceso (o te pase las claves por un gestor de contraseñas)
solo de lo que necesites para el mantenimiento.

---

## Qué usa la web y qué lo cubre gratis

| Pieza             | Para qué                                     | Servicio                                     | Plan gratis (aprox.)                                         |
| ----------------- | -------------------------------------------- | -------------------------------------------- | ------------------------------------------------------------ |
| Servidor          | Web, API y base de datos (con Docker)        | Oracle Cloud "Always Free"                   | Máquina ARM de hasta 4 núcleos y 24 GB de RAM, sin vencer    |
| Fotos             | Originales y vistas previas (bucket privado) | Cloudflare R2                                | 10 GB; después ~US$ 0,015 por GB al mes, sin costo de bajada |
| Copias de la base | Respaldo diario de la base                   | Cloudflare R2 (otro bucket)                  | Entra en los mismos 10 GB                                    |
| Emails            | Confirmar cuenta, recuperar contraseña       | Resend (con dominio propio) o Brevo          | Resend: 100 por día · Brevo: 300 por día                     |
| Errores           | Aviso cuando algo falla                      | Sentry                                       | 5.000 errores por mes                                        |
| Web caída         | Aviso si la web no responde                  | UptimeRobot                                  | 50 monitores, cada 5 minutos                                 |
| Copias que fallan | Aviso si un día no hubo copia                | healthchecks.io                              | 20 chequeos                                                  |
| Cobros            | Pagos de los compradores                     | Mercado Pago                                 | Sin costo fijo: comisión por venta                           |
| Dominio           | La dirección de la web                       | `.com.ar` en NIC Argentina, o DuckDNS gratis | El `.com.ar` se paga por año (barato); DuckDNS es gratis     |

**Dominio: ¿propio o gratis?** Con DuckDNS (`algo.duckdns.org`) no se puede verificar el
dominio en Resend, así que los emails salen por Brevo desde una casilla verificada (por ejemplo,
el Gmail del fotógrafo) y llegan más seguido a spam. Para vender, **recomendamos el `.com.ar`**:
se ve profesional y los emails llegan bien.

---

## Lista de cuentas (marcá a medida que las crea el cliente)

- [ ] Mercado Pago (cuenta de vendedor) + una aplicación en "Tus integraciones"
- [ ] Oracle Cloud (región: Brasil Este - São Paulo o Chile Central - Santiago)
- [ ] Cloudflare (para R2)
- [ ] Dominio: NIC Argentina (`.com.ar`) o DuckDNS
- [ ] Resend (si hay dominio propio) o Brevo
- [ ] Sentry
- [ ] UptimeRobot
- [ ] healthchecks.io

---

## Paso 1. El servidor en Oracle Cloud

1. En Oracle Cloud: **Compute → Instances → Create instance**.
   - Imagen: **Ubuntu 24.04**.
   - Forma (shape): **Ampere (VM.Standard.A1.Flex)**, 2 a 4 OCPU y 12 a 24 GB de RAM (todo
     dentro de "Always Free").
   - Disco de arranque: 100 GB (el plan gratis da hasta 200 GB en total).
   - Descargá la **clave SSH** que te ofrece: sin ella no vas a poder entrar.
   - Si dice "Out of capacity", probá otra zona (Availability Domain) o más tarde.
2. Anotá la **IP pública** de la máquina.
3. Abrí los puertos 80 y 443:
   - En Oracle: la red de la instancia → **Security List** → agregá reglas de entrada
     (Ingress) TCP 80 y 443 desde `0.0.0.0/0`.
   - **Y también dentro de Ubuntu** (las imágenes de Oracle traen el firewall cerrado; es el
     error más común):
     ```bash
     sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 80 -j ACCEPT
     sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 443 -j ACCEPT
     sudo netfilter-persistent save
     ```
4. Entrá por SSH e instalá Docker:
   ```bash
   ssh -i clave.key ubuntu@<IP>
   curl -fsSL https://get.docker.com | sudo sh
   sudo usermod -aG docker ubuntu   # salí y volvé a entrar para que tome efecto
   ```

## Paso 2. El dominio

- **`.com.ar`:** comprarlo en NIC Argentina y, en la configuración de DNS, crear un registro
  **A** que apunte a la IP del servidor. (Conviene manejar el DNS desde Cloudflare: es gratis y
  después sirve para los registros del email.)
- **DuckDNS:** elegir el subdominio y poner la IP del servidor.

Probá que ande: `ping tudominio.com.ar` tiene que responder con la IP del servidor.

## Paso 3. Los buckets en Cloudflare R2

1. **R2 → Create bucket** dos veces, los dos **privados** (sin acceso público):
   - `imagenes` (las fotos)
   - `imagenes-copias` (las copias de la base)
2. **Manage R2 API Tokens → Create API token**, uno por bucket, con permiso
   **Object Read & Write** limitado a **ese** bucket. Guardá el Access Key ID y el Secret de
   cada uno (el secret se ve una sola vez).
3. Anotá el **Account ID** (está en la página de R2).
4. En el bucket `imagenes` → **Settings → CORS Policy**, pegá (con tu dominio):
   ```json
   [
     {
       "AllowedOrigins": ["https://tudominio.com.ar"],
       "AllowedMethods": ["GET"],
       "AllowedHeaders": ["*"],
       "MaxAgeSeconds": 3600
     }
   ]
   ```
   Sin esto, la galería 3D del inicio muestra las copias en blanco.

## Paso 4. Emails

- **Con dominio propio (Resend):** agregá el dominio en Resend y copiá en el DNS los registros
  que te pide (SPF, DKIM). Cuando diga "Verified", creá una API key. Datos SMTP:
  `SMTP_HOST=smtp.resend.com`, `SMTP_PORT=587`, `SMTP_USER=resend`, `SMTP_PASS=<la API key>`.
- **Con DuckDNS (Brevo):** verificá la casilla del fotógrafo como remitente y usá los datos
  SMTP que muestra Brevo en "SMTP & API".

## Paso 5. Mercado Pago

1. En **Tus integraciones**, creá una aplicación (pagos online, Checkout Pro).
2. Copiá el **Access Token de producción** (empieza con `APP_USR-`).
3. En **Webhooks**, cargá la URL `https://tudominio.com.ar/api/webhooks/payments/mercadopago`,
   marcá el evento **Pagos** y copiá la **clave secreta** que te muestra.

## Paso 6. Sentry

Creá un proyecto **Node.js (Express)** y copiá el **DSN**. En **Alerts**, dejá la alerta de
"issue nuevo" mandando a tu email.

## Paso 7. Subir la web y configurarla

1. En el servidor, bajá el proyecto. Si el repositorio es privado, creá en GitHub un token
   "fine-grained" de **solo lectura** para ese repositorio y usalo como contraseña:
   ```bash
   git clone https://github.com/<usuario>/<repositorio>.git web
   cd web
   cp .env.production.example .env.production
   nano .env.production
   ```
2. Completá todo lo que dice **CAMBIAR** y lo de los pasos anteriores:

   | Variable                                                 | Qué va                                                       |
   | -------------------------------------------------------- | ------------------------------------------------------------ |
   | `SITE_ADDRESS`, `APP_URL`, `WEB_ORIGINS`                 | Tu dominio (`tudominio.com.ar` y `https://tudominio.com.ar`) |
   | `POSTGRES_PASSWORD`, `SESSION_SECRET`                    | Claves largas al azar: `openssl rand -base64 48`             |
   | `MAIL_FROM`, `SMTP_*`                                    | Paso 4                                                       |
   | `S3_ENDPOINT`, `S3_*`, `IMAGES_ORIGIN`                   | Paso 3, bucket `imagenes` (reemplazá `<ACCOUNT_ID>`)         |
   | `BACKUP_S3_*`                                            | Paso 3, bucket `imagenes-copias`                             |
   | `BACKUP_PING_URL`                                        | La URL del chequeo de healthchecks.io                        |
   | `MERCADOPAGO_ACCESS_TOKEN`, `MERCADOPAGO_WEBHOOK_SECRET` | Paso 5                                                       |
   | `SENTRY_DSN`                                             | Paso 6                                                       |
   | `VITE_BRAND_NAME`                                        | El nombre de la marca                                        |

3. Levantá todo (la primera vez tarda varios minutos porque compila):
   ```bash
   docker compose -f docker-compose.prod.yml --env-file .env.production up -d --build
   ```
4. Creá el admin (con el email del fotógrafo, **después** de que se registre en la web y
   confirme el email):
   ```bash
   docker compose -f docker-compose.prod.yml --env-file .env.production run --rm migrate \
     pnpm exec tsx src/scripts/promote-admin.ts email-del-fotografo@ejemplo.com
   ```

## Paso 8. Monitores

- **UptimeRobot:** monitor HTTP(s) a `https://tudominio.com.ar/api/health`, avisando a tu email.
- **healthchecks.io:** un chequeo diario; su URL va en `BACKUP_PING_URL`. Si un día no hay
  copia, te llega un email.

## Paso 9. Prueba final (antes de entregar)

- [ ] La web abre con candado (HTTPS) en el dominio.
- [ ] Registrarse: llega el email de confirmación.
- [ ] El fotógrafo sube una foto con precio: se ve con marca de agua.
- [ ] La galería 3D del inicio muestra las fotos (si salen en blanco, revisá el CORS del paso 3).
- [ ] Compra real chica (el precio mínimo) con otra cuenta: el pago se aprueba, la foto aparece
      en Mis fotos y el original se descarga. Después se puede devolver desde Mercado Pago.
- [ ] Sentry recibe errores (o al menos el proyecto figura como configurado).
- [ ] UptimeRobot marca la web como "Up".
- [ ] Al día siguiente, healthchecks.io recibió la primera copia.

## Actualizar la web más adelante

```bash
cd web
git pull
docker compose -f docker-compose.prod.yml --env-file .env.production up -d --build
```

Las migraciones de la base se aplican solas antes de que arranque la API nueva.
