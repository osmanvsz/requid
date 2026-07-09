import { createServerFn } from '@tanstack/react-start';

import { storageUploadSchema } from '#/server/schemas/storage.schema';
import { uploadBytesToGcs } from '#/server/services/storage.service';
import { requireSession } from '#/server/auth';

const MAX_BYTES = 15 * 1024 * 1024; // 15 MiB

export const uploadToGcsFn = createServerFn({
  method: 'POST',
})
  .inputValidator(storageUploadSchema)
  .handler(async ({ data }) => {
    await requireSession();

    const buffer = Buffer.from(data.base64Content, 'base64');

    if (buffer.byteLength > MAX_BYTES) {
      throw new Error(`Archivo demasiado grande (máx. ${MAX_BYTES} bytes).`);
    }

    return uploadBytesToGcs({
      fileName: data.fileName,
      contentType: data.contentType,
      prefix: 'uploads',
      body: buffer,
    });
  });
