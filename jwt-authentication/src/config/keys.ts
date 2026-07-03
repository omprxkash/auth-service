import fs from 'fs';
import path from 'path';

function loadKey(filename: string): string {
  const keyPath = path.resolve(process.cwd(), 'keys', filename);
  return fs.readFileSync(keyPath, 'utf8');
}

export const privateKey = loadKey('private.pem');
export const publicKey = loadKey('public.pem');
