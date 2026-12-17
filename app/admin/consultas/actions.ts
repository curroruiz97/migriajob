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

/** Atendida / pendiente, spam y nota interna de una consulta de /contacto. */
export async function actualizarConsultaAction(
  id: string,
  cambios: { handled?: boolean; is_spam?: boolean; notes?: string }
) {
  return safeAction(async () => {
    const { user, supabase } = await requireAdmin();
    const update: {
      handled?: boolean;
      handled_by?: string | null;
      handled_at?: string | null;
      is_spam?: boolean;
      notes?: string | null;
    } = {};
    if (cambios.handled !== undefined) {
      update.handled = cambios.handled;
      update.handled_by = cambios.handled ? user.id : null;
      update.handled_at = cambios.handled ? new Date().toISOString() : null;
    }
    if (cambios.is_spam !== undefined) update.is_spam = cambios.is_spam;
    if (cambios.notes !== undefined) update.notes = cambios.notes.trim() || null;

    const { error } = await supabase.from('contact_requests').update(update).eq('id', id);
    if (error) return { error: error.message };
    revalidatePath('/admin/consultas');
    revalidatePath(`/admin/consultas/${id}`);
    return { ok: true as const };
  });
}
