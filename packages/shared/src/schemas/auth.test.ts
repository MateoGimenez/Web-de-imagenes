import { describe, expect, it } from 'vitest';
import {
  changePasswordInputSchema,
  creatorHandleSchema,
  emailSchema,
  emailTokenSchema,
  passwordSchema,
} from './auth.js';

describe('emailSchema', () => {
  it('normaliza espacios y mayúsculas', () => {
    expect(emailSchema.parse('  Ana@Ejemplo.COM ')).toBe('ana@ejemplo.com');
  });

  it('rechaza emails inválidos', () => {
    expect(emailSchema.safeParse('no-es-un-email').success).toBe(false);
  });
});

describe('passwordSchema', () => {
  it('exige entre 8 y 128 caracteres', () => {
    expect(passwordSchema.safeParse('1234567').success).toBe(false);
    expect(passwordSchema.safeParse('12345678').success).toBe(true);
    expect(passwordSchema.safeParse('a'.repeat(129)).success).toBe(false);
  });
});

describe('emailTokenSchema', () => {
  it('acepta solo tokens base64url de 43 caracteres', () => {
    expect(emailTokenSchema.safeParse('a'.repeat(43)).success).toBe(true);
    expect(emailTokenSchema.safeParse('a'.repeat(42)).success).toBe(false);
    expect(emailTokenSchema.safeParse(`${'a'.repeat(42)}$`).success).toBe(false);
  });
});

describe('creatorHandleSchema', () => {
  it('normaliza a minúsculas y valida el formato', () => {
    expect(creatorHandleSchema.parse('Ana_Foto')).toBe('ana_foto');
    expect(creatorHandleSchema.safeParse('ab').success).toBe(false);
    expect(creatorHandleSchema.safeParse('con espacio').success).toBe(false);
  });
});

describe('changePasswordInputSchema', () => {
  it('pide la actual y una nueva válida y distinta', () => {
    const ok = { currentPassword: 'vieja-clave', newPassword: 'nueva-clave-123' };
    expect(changePasswordInputSchema.parse(ok)).toEqual(ok);
    expect(changePasswordInputSchema.safeParse({ ...ok, currentPassword: '' }).success).toBe(false);
    expect(changePasswordInputSchema.safeParse({ ...ok, newPassword: 'corta' }).success).toBe(
      false,
    );
  });

  it('rechaza repetir la misma contraseña', () => {
    const result = changePasswordInputSchema.safeParse({
      currentPassword: 'misma-clave-1',
      newPassword: 'misma-clave-1',
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(['newPassword']);
  });
});
