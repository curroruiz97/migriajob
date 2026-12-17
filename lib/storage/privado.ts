import 'server-only';

import type { SupabaseClient } from '@supabase/supabase-js';
import { createAdminClient } from '@/lib/supabase/admin';

/**
 * Archivos privados: documentos de expedientes y de empresas cliente.
 *
 * Viven en dos buckets sin acceso público («expedientes» y «empresas», ver la
 * migración 0024). Se suben desde el navegador con la sesión del equipo (ver
 * `subir-cliente.ts`; por el servidor Vercel corta a 4,5 MB) y se descargan
 * con enlaces firmados de una hora, que se generan en el servidor después de
 * comprobar quién mira.
 *
 * En la base de datos se guarda la RUTA dentro del bucket, nunca un enlace:
 * un enlace firmado caduca, la ruta no.
 */

export type BucketPrivado = 'expedientes' | 'empresas';

/** Borra un archivo privado. Si falla no bloquea: la fila ya se ha borrado. */
export async function borrarPrivado(
  supabase: SupabaseClient,
  bucket: BucketPrivado,
  path: string | null | undefined
): Promise<void> {
  if (!path || path.startsWith('http')) return;
  const { error } = await supabase.storage.from(bucket).remove([path]);
  if (error) console.warn(`[privado] no se pudo borrar ${bucket}/${path}:`, error.message);
}

/**
 * Enlaces firmados (1 hora) para varias rutas a la vez.
 *
 * Usa la clave de servicio para que también sirva a la empresa cliente, que
 * no tiene permiso sobre el bucket: QUIEN LLAMA debe haber comprobado antes
 * que esas rutas son de quien mira. Las rutas que ya son un enlace (datos
 * antiguos) se devuelven tal cual.
 */
export async function firmarRutas(
  bucket: BucketPrivado,
  rutas: Array<string | null | undefined>
): Promise<Record<string, string>> {
  const resultado: Record<string, string> = {};
  const pendientes: string[] = [];
  for (const r of rutas) {
    if (!r) continue;
    if (r.startsWith('http')) resultado[r] = r;
    else pendientes.push(r);
  }
  if (pendientes.length === 0) return resultado;

  const admin = createAdminClient();
  if (!admin) return resultado;

  const { data } = await admin.storage.from(bucket).createSignedUrls(pendientes, 60 * 60);
  for (const item of data ?? []) {
    if (item.path && item.signedUrl) resultado[item.path] = item.signedUrl;
  }
  return resultado;
}
