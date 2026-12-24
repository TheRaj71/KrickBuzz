import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import type { UserDTO } from '@krikbuzz/shared';
import { env } from '../env.js';

let s3Client: S3Client | null = null;

export function isStorageConfigured(): boolean {
  return Boolean(
    env.AWS_ENDPOINT_URL_S3 &&
      env.AWS_ACCESS_KEY_ID &&
      env.AWS_SECRET_ACCESS_KEY &&
      env.S3_BUCKET,
  );
}

function getClient(): S3Client | null {
  if (!isStorageConfigured()) return null;
  if (!s3Client) {
    s3Client = new S3Client({
      region: env.AWS_REGION,
      endpoint: env.AWS_ENDPOINT_URL_S3,
      forcePathStyle: true,
      credentials: {
        accessKeyId: env.AWS_ACCESS_KEY_ID,
        secretAccessKey: env.AWS_SECRET_ACCESS_KEY,
      },
    });
  }
  return s3Client;
}

export async function uploadAvatarObject(params: {
  userId: string;
  body: Buffer;
  contentType: 'image/png' | 'image/jpeg' | 'image/webp';
}): Promise<string> {
  const client = getClient();
  if (!client) {
    throw new Error('Object storage is not configured');
  }
  const ext =
    params.contentType === 'image/png'
      ? 'png'
      : params.contentType === 'image/webp'
        ? 'webp'
        : 'jpg';
  const key = `avatars/${params.userId}/${Date.now()}.${ext}`;
  await client.send(
    new PutObjectCommand({
      Bucket: env.S3_BUCKET,
      Key: key,
      Body: params.body,
      ContentType: params.contentType,
      CacheControl: 'public, max-age=31536000, immutable',
    }),
  );
  return key;
}

export async function deleteAvatarObject(key: string): Promise<void> {
  const client = getClient();
  if (!client || !key || /^https?:\/\//i.test(key)) return;
  try {
    await client.send(
      new DeleteObjectCommand({
        Bucket: env.S3_BUCKET,
        Key: key,
      }),
    );
  } catch {
    // Non-fatal cleanup
  }
}

export async function resolveAvatarUrl(raw: string | null | undefined): Promise<string | null> {
  if (!raw) return null;
  // External OAuth avatar URLs (Google / GitHub) pass straight through
  if (/^https?:\/\//i.test(raw)) return raw;
  const client = getClient();
  if (!client) return null;
  try {
    return await getSignedUrl(
      client,
      new GetObjectCommand({
        Bucket: env.S3_BUCKET,
        Key: raw,
      }),
      { expiresIn: 3600 * 6 },
    );
  } catch {
    return null;
  }
}

export async function resolveUserDTO(user: UserDTO): Promise<UserDTO> {
  if (!user.avatarUrl || /^https?:\/\//i.test(user.avatarUrl)) {
    return user;
  }
  const signed = await resolveAvatarUrl(user.avatarUrl);
  return { ...user, avatarUrl: signed };
}
