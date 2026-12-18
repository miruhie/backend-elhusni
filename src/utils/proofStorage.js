import { randomUUID } from 'node:crypto';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { env } from '../config/env.js';
import { HttpError } from './http.js';

const signatures = [
  { type: 'image/jpeg', extension: 'jpg', matches: (buffer) => buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff },
  { type: 'image/png', extension: 'png', matches: (buffer) => buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  { type: 'application/pdf', extension: 'pdf', matches: (buffer) => buffer.subarray(0, 5).toString('ascii') === '%PDF-' }
];

export function inspectProof(buffer) {
  const detected = signatures.find((signature) => signature.matches(buffer));
  if (!detected) throw new HttpError(422, 'Format bukti harus JPG, PNG, atau PDF', 'INVALID_PROOF_FORMAT');
  return detected;
}

function storagePath(storageKey) {
  if (typeof storageKey !== 'string' || !/^[0-9a-f-]{36}\.(jpg|png|pdf)$/.test(storageKey)) {
    throw new HttpError(500, 'Berkas bukti tidak dapat diakses', 'PROOF_STORAGE_ERROR');
  }
  return path.join(env.proofStorageDir, storageKey);
}

export async function storeProof(buffer, detectedType) {
  await mkdir(env.proofStorageDir, { recursive: true });
  const storageKey = `${randomUUID()}.${detectedType.extension}`;
  await writeFile(storagePath(storageKey), buffer, { flag: 'wx', mode: 0o600 });
  return { storageKey, fileName: `proof.${detectedType.extension}` };
}

export async function deleteProof(storageKey) {
  if (!storageKey) return;
  try { await unlink(storagePath(storageKey)); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
}

export function proofFilePath(storageKey) {
  return storagePath(storageKey);
}
