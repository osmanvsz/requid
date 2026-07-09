import { env } from '#/env';

export type GcsUploadInput = {
  fileName: string;
  contentType: string;
  /** Prefix within the bucket, e.g. `uploads` or `app` (without trailing `/`) */
  prefix: string;
  body: Buffer;
};

export type GcsUploadResult = {
  objectName: string;
  bucket: string;
  size: number;
};

export type GcsDownloadInput = {
  bucket: string;
  objectKey: string;
};

function requireStorageConfig() {
  if (!env.GCP_PROJECT_ID || !env.GCS_KEY_FILE || !env.GCS_BUCKET_NAME) {
    throw new Error('Google Cloud Storage is not configured correctly.');
  }

  return {
    projectId: env.GCP_PROJECT_ID,
    keyFilename: env.GCS_KEY_FILE,
    bucketName: env.GCS_BUCKET_NAME,
  };
}

/**
 * Upload bytes to Google Cloud Storage.
 */
export async function uploadBytesToGcs(input: GcsUploadInput): Promise<GcsUploadResult> {
  const { Storage } = await import('@google-cloud/storage');
  const config = requireStorageConfig();

  const storage = new Storage({
    projectId: config.projectId,
    keyFilename: config.keyFilename,
  });

  const bucket = storage.bucket(config.bucketName);
  const safeName = input.fileName.replaceAll(/[^a-zA-Z0-9.\-_]/g, '_');
  const objectName = `${input.prefix}/${Date.now()}-${safeName}`;
  const file = bucket.file(objectName);

  await file.save(input.body, {
    contentType: input.contentType,
    resumable: false,
    public: false,
    metadata: {
      cacheControl: 'private, max-age=0, no-cache',
    },
  });

  return {
    objectName,
    bucket: config.bucketName,
    size: input.body.byteLength,
  };
}

export async function downloadBytesFromGcs(input: GcsDownloadInput): Promise<Buffer> {
  const { Storage } = await import('@google-cloud/storage');
  const config = requireStorageConfig();

  const storage = new Storage({
    projectId: config.projectId,
    keyFilename: config.keyFilename,
  });

  const [buffer] = await storage.bucket(input.bucket).file(input.objectKey).download();
  return buffer;
}
