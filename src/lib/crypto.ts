import crypto from "node:crypto";

const ENC_PREFIX = "enc:";

function loadKeyRing(): { activeVersion: string; keys: Record<string, Buffer> } {
  const activeVersion = process.env.KYC_ENCRYPTION_KEY_VERSION || "v1";
  const keys: Record<string, Buffer> = {};

  if (process.env.KYC_ENCRYPTION_KEYS_JSON) {
    try {
      const parsed = JSON.parse(process.env.KYC_ENCRYPTION_KEYS_JSON) as Record<string, string>;
      for (const [ver, b64] of Object.entries(parsed)) {
        const buf = Buffer.from(b64, "base64");
        if (buf.length === 32) keys[ver] = buf;
      }
    } catch {
      throw new Error("Invalid KYC_ENCRYPTION_KEYS_JSON format");
    }
  }

  if (process.env.KYC_ENCRYPTION_KEY) {
    const raw = process.env.KYC_ENCRYPTION_KEY.trim();
    const buf =
      raw.length === 64 && /^[0-9a-fA-F]+$/.test(raw)
        ? Buffer.from(raw, "hex")
        : Buffer.from(raw, "base64");
    if (buf.length !== 32) {
      throw new Error("KYC_ENCRYPTION_KEY must decode to exactly 32 bytes (256-bit AES key)");
    }
    keys[activeVersion] = buf;
  }

  // Deterministic development-only fallback so local test/dev runs without crashing;
  // production MUST fail closed if KYC_ENCRYPTION_KEY is unset.
  if (!keys[activeVersion]) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("KYC_ENCRYPTION_KEY is required in production");
    }
    keys[activeVersion] = crypto
      .createHash("sha256")
      .update(process.env.NEXTAUTH_SECRET || "ess-os-dev-kyc-key-only")
      .digest();
  }

  return { activeVersion, keys };
}

/**
 * Encrypts sensitive PII (Aadhaar, PAN, Bank Account, IFSC) with AES-256-GCM.
 * Format: enc:<version>:<iv_b64>:<tag_b64>:<ciphertext_b64>
 */
export function encryptPii(plaintext?: string | null): string | null {
  if (plaintext === null || plaintext === undefined) return null;
  const trimmed = String(plaintext).trim();
  if (!trimmed) return null;
  if (trimmed.startsWith(ENC_PREFIX)) return trimmed;

  const { activeVersion, keys } = loadKeyRing();
  const key = keys[activeVersion];
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const ciphertext = Buffer.concat([cipher.update(trimmed, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return `${ENC_PREFIX}${activeVersion}:${iv.toString("base64")}:${authTag.toString("base64")}:${ciphertext.toString("base64")}`;
}

/**
 * Decrypts AES-256-GCM encrypted PII. Gracefully returns legacy plaintext rows
 * that were stored prior to encryption rollout.
 */
export function decryptPii(encoded?: string | null): string | null {
  if (encoded === null || encoded === undefined) return null;
  if (!encoded.startsWith(ENC_PREFIX)) {
    return encoded; // Legacy plaintext row prior to backfill
  }

  const body = encoded.slice(ENC_PREFIX.length);
  const parts = body.split(":");
  if (parts.length !== 4) return null;
  const [version, ivB64, tagB64, dataB64] = parts;

  const { keys } = loadKeyRing();
  const key = keys[version];
  if (!key) {
    throw new Error(`Unknown KYC encryption key version: ${version}`);
  }

  const decipher = crypto.createDecipheriv("aes-256-gcm", key, Buffer.from(ivB64, "base64"));
  decipher.setAuthTag(Buffer.from(tagB64, "base64"));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataB64, "base64")),
    decipher.final(),
  ]);
  return decrypted.toString("utf8");
}

export function isEncryptedPii(val?: string | null): boolean {
  return typeof val === "string" && val.startsWith(ENC_PREFIX);
}

export function maskAadhaar(val?: string | null): string | null {
  if (!val) return null;
  const digits = val.replace(/\s+/g, "");
  if (digits.length <= 4) return "XXXX";
  return `XXXX-XXXX-${digits.slice(-4)}`;
}

export function maskPan(val?: string | null): string | null {
  if (!val) return null;
  if (val.length < 4) return "XXXXX";
  return `${val.slice(0, 2)}XXXXX${val.slice(-3)}`;
}

export function maskAccountNumber(val?: string | null): string | null {
  if (!val) return null;
  if (val.length <= 4) return "XXXX";
  return `${"X".repeat(Math.max(4, val.length - 4))}${val.slice(-4)}`;
}
