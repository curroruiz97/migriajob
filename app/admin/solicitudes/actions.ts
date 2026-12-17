'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { safeAction } from '@/lib/actions/safe';
import { createNotification } from '@/lib/notifications/create';

async function requireAdmin() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('No autenticado');
  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).maybeSingle();
  if (profile?.role !== 'admin') throw new Error('Acceso denegado');
  return { user, supabase };
}

/** Traduce los errores de la base de datos al lenguaje del equipo. */
function explicarError(message: string): string {
  if (message.includes('candidato_con_conformidad')) {
    return 'El candidato ya tiene un proceso migratorio en curso: no se puede proponer a otra oferta.';
  }
  if (message.includes('perfil_bloqueado')) return 'Este perfil está bloqueado.';
  if (message.includes('duplicate')) return 'El candidato ya está inscrito en esa oferta.';
  return message;
}

/**
 * Propone a un candidato para otra oferta, mientras no esté contratado en
 * ninguna. Crea la candidatura en esa oferta (preseleccionada, porque ya la
 * ha elegido el equipo) y, si el candidato tiene cuenta, le avisa.
 */
export async function proponerOtraOfertaAction(candidateId: string, jobId: string) {
  return safeAction(async () => {
    const { user, supabase } = await requireAdmin();

    const { data: job } = await supabase.from('jobs').select('id, title').eq('id', jobId).maybeSingle();
    if (!job) return { error: 'Oferta no encontrada' };

    const { data, error } = await supabase
      .from('applications')
      .insert({ candidate_id: candidateId, job_id: jobId, status: 'shortlisted', proposed_by: user.id })
      .select('id')
      .single();
    if (error) return { error: explicarError(error.message) };

    const { data: candidato } = await supabase
      .from('candidates')
      .select('profile_id')
      .eq('id', candidateId)
      .maybeSingle();
    if (candidato?.profile_id) {
      await createNotification({
        supabase,
        userId: candidato.profile_id,
        type: 'application_status_changed',
        payload: {
          message: `Te hemos propuesto para la oferta «${job.title}»`,
          application_id: data.id,
          job_id: jobId,
        },
        push: {
          title: 'Nueva oferta para ti',
          body: `Te hemos propuesto para «${job.title}»`,
          link: '/dashboard/solicitudes',
        },
      }).catch(() => undefined);
    }

    revalidatePath('/admin/solicitudes');
    return { ok: true as const, id: data.id as string };
  });
}
