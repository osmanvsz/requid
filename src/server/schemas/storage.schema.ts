import { z } from 'zod';

const ALLOWED_MIME_TYPES = [
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'text/plain',
  'text/csv',
] as const;

export const storageUploadSchema = z.object({
  fileName: z.string().min(1, 'El nombre del archivo es requerido'),
  contentType: z.enum(ALLOWED_MIME_TYPES, {
    message: `Tipo de archivo no permitido. Tipos válidos: ${ALLOWED_MIME_TYPES.join(', ')}`,
  }),
  base64Content: z.string().min(1, 'El contenido del archivo es requerido'),
});

export type StorageUploadInput = z.infer<typeof storageUploadSchema>;
