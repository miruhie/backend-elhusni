import { randomUUID } from 'node:crypto';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { env } from '../config/env.js';
import { HttpError } from './http.js';

const formats = [
  { extension: 'jpg', mime: 'image/jpeg', matches: (b) => b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { extension: 'png', mime: 'image/png', matches: (b) => b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) },
  { extension: 'webp', mime: 'image/webp', matches: (b) => b.length >= 12 && b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP' }
];

export async function storeAvatar(file) {
  const format = formats.find((item) => item.matches(file.buffer));
  if (!format) throw new HttpError(422, 'Foto profil harus JPG, PNG, atau WEBP', 'INVALID_AVATAR_FORMAT');
  await mkdir(env.avatarStorageDir, { recursive: true });
  const name = `${randomUUID()}.${format.extension}`;
  await writeFile(path.join(env.avatarStorageDir, name), file.buffer, { flag: 'wx', mode: 0o644 });
  return `/uploads/avatars/${name}`;
}

export async function deleteAvatar(url) {
  const match = typeof url === 'string' && /^\/uploads\/avatars\/([0-9a-f-]{36}\.(?:jpg|png|webp))$/.exec(url);
  if (!match) return;
  try { await unlink(path.join(env.avatarStorageDir, match[1])); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
}
