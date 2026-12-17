import 'server-only';

import { createClient } from '@/lib/supabase/server';

/**
 * La empresa cliente de quien tiene la sesión (o null si no es empresa).
 * El equipo de Talnet también puede tener una empresa propia de pruebas;
 * por eso se devuelve también si es del equipo.
 */
export async function empresaDeLaSesion(): Promise<{
  userId: string;
  esEquipo: boolean;
  empresa: { id: string; name: string } | null;
} | null> {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (!userId) return null;

  const [{ data: perfil }, { data: empresa }] = await Promise.all([
    supabase.from('profiles').select('role').eq('id', userId).maybeSingle<{ role: string }>(),
    supabase.from('companies').select('id, name').eq('owner_id', userId).maybeSingle<{ id: string; name: string }>(),
  ]);

  return { userId, esEquipo: perfil?.role === 'admin', empresa: empresa ?? null };
}
