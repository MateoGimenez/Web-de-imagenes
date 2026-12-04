import { describe, expect, it } from 'vitest';
import { loadEnv } from './env.js';

const validEnv = {
  DATABASE_URL: 'postgresql://app:app@localhost:5432/imagenes',
  WEB_ORIGINS: 'http://localhost:5173, https://ejemplo.com',
  APP_URL: 'http://localhost:5173/',
  SESSION_SECRET: 'x'.repeat(32),
  STORAGE_DRIVER: 'local',
  MOCK_PAYMENT_WEBHOOK_SECRET: 'y'.repeat(32),
};

describe('loadEnv', () => {
  it('aplica valores por defecto, separa los orígenes y quita la barra final de APP_URL', () => {
    const env = loadEnv(validEnv);

    expect(env.API_PORT).toBe(4000);
    expect(env.NODE_ENV).toBe('development');
    expect(env.WEB_ORIGINS).toEqual(['http://localhost:5173', 'https://ejemplo.com']);
    expect(env.APP_URL).toBe('http://localhost:5173');
    expect(env.SMTP_SECURE).toBe(false);
  });

  it('trata las variables vacías como no definidas (como quedan al copiar .env.example)', () => {
    const env = loadEnv({
      ...validEnv,
      S3_ENDPOINT: '',
      S3_BUCKET: '',
      SMTP_USER: '',
      LOG_LEVEL: '',
    });
    expect(env.S3_ENDPOINT).toBeUndefined();
    expect(env.SMTP_USER).toBeUndefined();
    expect(env.LOG_LEVEL).toBe('info');
  });

  it('falla si falta DATABASE_URL', () => {
    const { DATABASE_URL: _omit, ...rest } = validEnv;
    expect(() => loadEnv(rest)).toThrow(/DATABASE_URL/);
  });

  it('falla si un origen de CORS no es una URL http(s)', () => {
    expect(() => loadEnv({ ...validEnv, WEB_ORIGINS: 'javascript:alert(1)' })).toThrow(
      /WEB_ORIGINS/,
    );
  });

  it('falla si la base no es Postgres', () => {
    expect(() => loadEnv({ ...validEnv, DATABASE_URL: 'mysql://localhost/db' })).toThrow(
      /DATABASE_URL/,
    );
  });

  it('exige un SESSION_SECRET de al menos 32 caracteres', () => {
    expect(() => loadEnv({ ...validEnv, SESSION_SECRET: 'corto' })).toThrow(/SESSION_SECRET/);
  });

  it('con almacenamiento S3 exige sus credenciales; en producción prohíbe el disco local', () => {
    expect(() => loadEnv({ ...validEnv, STORAGE_DRIVER: 's3' })).toThrow(/S3_ENDPOINT/);
    expect(() =>
      loadEnv({ ...validEnv, NODE_ENV: 'production', APP_URL: 'https://ejemplo.com' }),
    ).toThrow(/R2\/S3/);
  });

  it('valida la vida de las URLs firmadas (2 a 5 minutos)', () => {
    expect(() => loadEnv({ ...validEnv, ORIGINAL_URL_TTL_SECONDS: '3600' })).toThrow(
      /ORIGINAL_URL_TTL_SECONDS/,
    );
  });

  it('en producción exige HTTPS y emails por SMTP', () => {
    expect(() =>
      loadEnv({ ...validEnv, NODE_ENV: 'production', APP_URL: 'http://ejemplo.com' }),
    ).toThrow(/APP_URL/);
    expect(() =>
      loadEnv({
        ...validEnv,
        NODE_ENV: 'production',
        APP_URL: 'https://ejemplo.com',
        MAIL_TRANSPORT: 'console',
      }),
    ).toThrow(/MAIL_TRANSPORT/);
  });

  it('moneda del sitio: ARS por defecto, código ISO de 3 letras', () => {
    expect(loadEnv(validEnv).SITE_CURRENCY).toBe('ARS');
    expect(loadEnv({ ...validEnv, SITE_CURRENCY: 'usd' }).SITE_CURRENCY).toBe('USD');
    expect(() => loadEnv({ ...validEnv, SITE_CURRENCY: 'pesos' })).toThrow(/SITE_CURRENCY/);
  });

  it('la pasarela de prueba exige su secreto y está prohibida en producción', () => {
    const { MOCK_PAYMENT_WEBHOOK_SECRET: _omit, ...withoutSecret } = validEnv;
    expect(() => loadEnv(withoutSecret)).toThrow(/MOCK_PAYMENT_WEBHOOK_SECRET/);
    expect(() =>
      loadEnv({ ...validEnv, NODE_ENV: 'production', APP_URL: 'https://ejemplo.com' }),
    ).toThrow(/PAYMENT_PROVIDER/);
  });

  it('solo se aceptan Mercado Pago y la pasarela de prueba', () => {
    expect(() => loadEnv({ ...validEnv, PAYMENT_PROVIDER: 'stripe' })).toThrow(/PAYMENT_PROVIDER/);
    expect(() => loadEnv({ ...validEnv, PAYMENT_PROVIDER: 'transfer' })).toThrow(
      /PAYMENT_PROVIDER/,
    );
  });

  it('Mercado Pago exige access token y clave secreta de webhooks', () => {
    expect(() => loadEnv({ ...validEnv, PAYMENT_PROVIDER: 'mercadopago' })).toThrow(
      /MERCADOPAGO_ACCESS_TOKEN/,
    );
    const env = loadEnv({
      ...validEnv,
      PAYMENT_PROVIDER: 'mercadopago',
      MERCADOPAGO_ACCESS_TOKEN: 'TEST-1234-abcd',
      MERCADOPAGO_WEBHOOK_SECRET: 'z'.repeat(16),
      PAYMENT_WEBHOOK_BASE_URL: 'https://mi-tunel.ejemplo.com/',
    });
    expect(env.PAYMENT_WEBHOOK_BASE_URL).toBe('https://mi-tunel.ejemplo.com');
  });

  it('en producción los avisos de pago tienen que ir por HTTPS', () => {
    expect(() =>
      loadEnv({
        ...validEnv,
        NODE_ENV: 'production',
        APP_URL: 'https://ejemplo.com',
        STORAGE_DRIVER: 's3',
        S3_ENDPOINT: 'https://r2.ejemplo.com',
        S3_BUCKET: 'b',
        S3_ACCESS_KEY_ID: 'k',
        S3_SECRET_ACCESS_KEY: 's',
        PAYMENT_PROVIDER: 'mercadopago',
        MERCADOPAGO_ACCESS_TOKEN: 'APP_USR-1234-abcd',
        MERCADOPAGO_WEBHOOK_SECRET: 'z'.repeat(16),
        PAYMENT_WEBHOOK_BASE_URL: 'http://ejemplo.com',
      }),
    ).toThrow(/PAYMENT_WEBHOOK_BASE_URL/);
  });

  it('RATE_LIMIT_SCALE: 1 por defecto, se puede subir para pruebas pero nunca en producción', () => {
    expect(loadEnv(validEnv).RATE_LIMIT_SCALE).toBe(1);
    expect(loadEnv({ ...validEnv, RATE_LIMIT_SCALE: '50' }).RATE_LIMIT_SCALE).toBe(50);
    expect(() => loadEnv({ ...validEnv, RATE_LIMIT_SCALE: '0' })).toThrow(/RATE_LIMIT_SCALE/);
    expect(() =>
      loadEnv({
        ...validEnv,
        NODE_ENV: 'production',
        APP_URL: 'https://ejemplo.com',
        STORAGE_DRIVER: 's3',
        S3_ENDPOINT: 'https://r2.ejemplo.com',
        S3_BUCKET: 'b',
        S3_ACCESS_KEY_ID: 'k',
        S3_SECRET_ACCESS_KEY: 's',
        PAYMENT_PROVIDER: 'mercadopago',
        MERCADOPAGO_ACCESS_TOKEN: 'APP_USR-1234-abcd',
        MERCADOPAGO_WEBHOOK_SECRET: 'z'.repeat(16),
        RATE_LIMIT_SCALE: '10',
      }),
    ).toThrow(/RATE_LIMIT_SCALE/);
  });
  it('monitoreo: Sentry es opcional y su DSN tiene que ser una URL', () => {
    expect(loadEnv(validEnv).SENTRY_DSN).toBeUndefined();
    expect(loadEnv({ ...validEnv, SENTRY_DSN: '' }).SENTRY_DSN).toBeUndefined();
    const env = loadEnv({
      ...validEnv,
      SENTRY_DSN: 'https://clave@o1.ingest.sentry.io/123',
      APP_RELEASE: 'abc123',
    });
    expect(env.SENTRY_DSN).toBe('https://clave@o1.ingest.sentry.io/123');
    expect(env.APP_RELEASE).toBe('abc123');
    expect(() => loadEnv({ ...validEnv, SENTRY_DSN: 'no-es-una-url' })).toThrow(/SENTRY_DSN/);
  });

  describe('CDN de vistas previas', () => {
    const s3 = {
      ...validEnv,
      STORAGE_DRIVER: 's3',
      S3_ENDPOINT: 'https://cuenta.r2.cloudflarestorage.com',
      S3_BUCKET: 'imagenes',
      S3_ACCESS_KEY_ID: 'clave',
      S3_SECRET_ACCESS_KEY: 'secreto',
    };

    it('es opcional y quita la barra final de la URL pública', () => {
      expect(loadEnv(s3).CDN_PREVIEWS_BUCKET).toBeUndefined();
      const env = loadEnv({
        ...s3,
        CDN_PREVIEWS_BUCKET: 'vistas',
        CDN_PREVIEWS_PUBLIC_URL: 'https://vistas.ejemplo.com/',
      });
      expect(env.CDN_PREVIEWS_PUBLIC_URL).toBe('https://vistas.ejemplo.com');
      expect(env.CDN_PREVIEWS_MAX_AGE_SECONDS).toBe(3600);
    });

    it('nunca puede ser el bucket de los originales', () => {
      expect(() => loadEnv({ ...s3, CDN_PREVIEWS_BUCKET: 'imagenes' })).toThrow(/OTRO/);
    });

    it('necesita S3 y, para publicar, el bucket', () => {
      expect(() => loadEnv({ ...validEnv, CDN_PREVIEWS_BUCKET: 'vistas' })).toThrow(
        /STORAGE_DRIVER=s3/,
      );
      expect(() =>
        loadEnv({ ...s3, CDN_PREVIEWS_PUBLIC_URL: 'https://vistas.ejemplo.com' }),
      ).toThrow(/CDN_PREVIEWS_BUCKET/);
    });
  });
});
