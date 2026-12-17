'use client';

import { createClient } from '@/lib/supabase/client';

/**
 * Subida de archivos privados desde el navegador (documentos de expedientes y
 * de empresas). Va directa a Supabase Storage con la sesión de quien sube: la
 * política del bucket solo deja escribir al equipo. Después, una server action
 * guarda la ruta en la tabla que toque.
 *
 * No pasa por el servidor a propósito: Vercel corta los cuerpos de más de
 * 4,5 MB y un pasaporte escaneado o un contrato los supera con facilidad.
 */

export type BucketPrivado = 'expedientes' | 'empresas';

export const MAX_MB = 15;

const TIPOS_PERMITIDOS = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
]);

export const ACCEPT_ARCHIVOS = '.pdf,.jpg,.jpeg,.png,.webp,.heic,.doc,.docx,.xls,.xlsx';

function limpiarNombre(nombre: string): string {
  const base = nombre.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  return base.replace(/[^a-zA-Z0-9._-]+/g, '_').replace(/_+/g, '_').slice(-120) || 'archivo';
}

export type ArchivoSubido = { path: string; name: string; type: string; size: number };

export async function subirArchivoPrivado(
  bucket: BucketPrivado,
  carpeta: string,
  archivo: File | null | undefined
): Promise<ArchivoSubido | { error: string }> {
  if (!archivo || archivo.size === 0) return { error: 'Elige un archivo.' };
  if (archivo.size > MAX_MB * 1024 * 1024) return { error: `El archivo no puede pesar más de ${MAX_MB} MB.` };
  if (archivo.type && !TIPOS_PERMITIDOS.has(archivo.type)) {
    return { error: 'Formato no admitido. Sube PDF, imagen, Word o Excel.' };
  }

  const path = `${carpeta}/${Date.now()}-${limpiarNombre(archivo.name)}`;
  const supabase = createClient();
  const { error } = await supabase.storage
    .from(bucket)
    .upload(path, archivo, { contentType: archivo.type || 'application/octet-stream', upsert: false });

  if (error) return { error: `No se pudo subir el archivo: ${error.message}` };
  return { path, name: archivo.name, type: archivo.type, size: archivo.size };
}
