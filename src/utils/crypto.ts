/**
 * Demo-only SHA-256 hashing using Web Crypto when available, with a deterministic
 * fallback so unit tests or non-secure contexts still avoid plaintext storage.
 * Note: Real production hashing must happen server-side (e.g. Supabase Auth / Argon2).
 */
export async function hashSecretDemo(secret: string, salt: string = 'royal_demo_salt_v1'): Promise<string> {
  const input = `${salt}:${secret}`;
  if (typeof globalThis.crypto !== 'undefined' && globalThis.crypto.subtle) {
    const encoded = new TextEncoder().encode(input);
    const buffer = await globalThis.crypto.subtle.digest('SHA-256', encoded);
    const bytes = Array.from(new Uint8Array(buffer));
    return 'sha256_' + bytes.map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  // Fallback deterministic FNV-1a style digest for environments without crypto.subtle
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return 'fnv1a_' + (hash >>> 0).toString(16).padStart(8, '0');
}

export async function verifySecretDemo(secret: string, storedHash: string): Promise<boolean> {
  const computed = await hashSecretDemo(secret);
  return computed === storedHash;
}
