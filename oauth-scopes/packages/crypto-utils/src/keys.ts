import { mkdir, readFile, writeFile, access } from "node:fs/promises";
import { join } from "node:path";
import { generateKeyPair, exportJWK, importJWK, type JWK, type KeyLike } from "jose";
import { randomToken } from "./random.js";

export interface SigningKey {
  kid: string;
  privateKey: KeyLike;
  publicJwk: JWK;
}

export async function loadOrCreateSigningKey(dir: string): Promise<SigningKey> {
  await mkdir(dir, { recursive: true });
  const privPath = join(dir, "rs256-private.jwk.json");
  const pubPath = join(dir, "rs256-public.jwk.json");

  if (await exists(privPath)) {
    const priv = JSON.parse(await readFile(privPath, "utf8")) as JWK;
    const pub = JSON.parse(await readFile(pubPath, "utf8")) as JWK;
    const privateKey = (await importJWK(priv, "RS256")) as KeyLike;
    return { kid: pub.kid ?? "default", privateKey, publicJwk: pub };
  }

  const { publicKey, privateKey } = await generateKeyPair("RS256", { modulusLength: 2048 });
  const kid = randomToken(8);
  const pubJwk = { ...(await exportJWK(publicKey)), kid, alg: "RS256", use: "sig" };
  const privJwk = { ...(await exportJWK(privateKey)), kid, alg: "RS256", use: "sig" };
  await writeFile(privPath, JSON.stringify(privJwk, null, 2), "utf8");
  await writeFile(pubPath, JSON.stringify(pubJwk, null, 2), "utf8");
  return { kid, privateKey, publicJwk: pubJwk };
}

async function exists(p: string): Promise<boolean> {
  try {
    await access(p);
    return true;
  } catch {
    return false;
  }
}
