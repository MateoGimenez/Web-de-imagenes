import argon2 from 'argon2';

// argon2id con los parámetros por defecto de la librería (64 MiB, 3 iteraciones, paralelismo 4),
// que cumplen las recomendaciones de OWASP.
const HASH_OPTIONS = { type: argon2.argon2id } as const;

export function hashPassword(password: string): Promise<string> {
  return argon2.hash(password, HASH_OPTIONS);
}

// Hash de una contraseña aleatoria, calculado una sola vez.
// Si el email no existe, igual verificamos contra este hash: así el tiempo de respuesta
// es el mismo y no se puede adivinar qué emails están registrados.
let dummyHashPromise: Promise<string> | undefined;
function getDummyHash(): Promise<string> {
  dummyHashPromise ??= hashPassword(`dummy-${String(Math.random())}`);
  return dummyHashPromise;
}

/** Verifica la contraseña. Si no hay hash (usuario inexistente) tarda lo mismo y devuelve false. */
export async function verifyPassword(hash: string | undefined, password: string): Promise<boolean> {
  const hashToCheck = hash ?? (await getDummyHash());
  try {
    const matches = await argon2.verify(hashToCheck, password);
    return hash !== undefined && matches;
  } catch {
    return false;
  }
}
