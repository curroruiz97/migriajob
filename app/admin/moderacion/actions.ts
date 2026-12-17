'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { safeAction } from '@/lib/actions/safe';

async function requireAdmin() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('No autenticado');
  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).maybeSingle();
  if (profile?.role !== 'admin') throw new Error('Acceso denegado');
  return { user, supabase };
}

/**
 * Bloquea un perfil de candidato: sale del catálogo público y la base de
 * datos le impide inscribirse en ofertas (0024). Desbloquear lo devuelve al
 * catálogo. No borra nada.
 */
export async function bloquearCandidatoAction(candidateId: string, motivo: string) {
  return safeAction(async () => {
    const { user, supabase } = await requireAdmin();
    const { error } = await supabase
      .from('candidates')
      .update({
        blocked_at: new Date().toISOString(),
        blocked_reason: motivo.trim() || null,
        blocked_by: user.id,
        is_public: false,
      })
      .eq('id', candidateId);
    if (error) return { error: error.message };
    revalidatePath('/admin/moderacion');
    revalidatePath('/admin/candidatos');
    return { ok: true as const };
  });
}

export async function desbloquearCandidatoAction(candidateId: string) {
  return safeAction(async () => {
    const { supabase } = await requireAdmin();
    const { error } = await supabase
      .from('candidates')
      .update({ blocked_at: null, blocked_reason: null, blocked_by: null, is_public: true })
      .eq('id', candidateId);
    if (error) return { error: error.message };
    revalidatePath('/admin/moderacion');
    revalidatePath('/admin/candidatos');
    return { ok: true as const };
  });
}
