'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { safeAction } from '@/lib/actions/safe';
import { borrarPrivado } from '@/lib/storage/privado';

type Stage = 'new' | 'contacted' | 'interview' | 'offer' | 'hired' | 'rejected';
const STAGES: Stage[] = ['new', 'contacted', 'interview', 'offer', 'hired', 'rejected'];

async function requireAdmin() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('No autenticado');
  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).maybeSingle();
  if (profile?.role !== 'admin') throw new Error('Acceso denegado');
  return { user, supabase };
}

/** Compatibilidad con el tablero antiguo: mover por etapa base. */
export async function updateProcessStageAction(processId: string, stage: Stage) {
  return safeAction(async () => {
    const { supabase } = await requireAdmin();
    const { error } = await supabase
      .from('selection_processes')
      .update({ stage, updated_at: new Date().toISOString() })
      .eq('id', processId);
    if (error) return { error: error.message };
    revalidatePath('/admin/procesos');
    return { ok: true as const };
  });
}

/**
 * Mueve un candidato a otra etapa del tablero. La base de datos ajusta la
 * etapa base y avisa a la empresa (0024).
 */
export async function moverProcesoAction(processId: string, stageDefId: string) {
  return safeAction(async () => {
    const { supabase } = await requireAdmin();
    const { error } = await supabase
      .from('selection_processes')
      .update({ stage_def_id: stageDefId, updated_at: new Date().toISOString() })
      .eq('id', processId);
    if (error) return { error: error.message };
    revalidatePath('/admin/procesos');
    return { ok: true as const };
  });
}

export async function createProcessAction(candidateId: string, jobId?: string) {
  return safeAction(async () => {
    const { user, supabase } = await requireAdmin();
    const { error } = await supabase.from('selection_processes').insert({
      employer_id: user.id,
      candidate_id: candidateId,
      job_id: jobId ?? null,
      stage: 'new',
    });
    // Conflict (proceso ya existe) lo ignoramos silenciosamente
    if (error && !error.message.includes('duplicate')) return { error: error.message };
    revalidatePath('/admin/procesos');
    return { ok: true as const };
  });
}

/** Cambia la oferta (y con ella la empresa) de un proceso. */
export async function asignarOfertaProcesoAction(processId: string, jobId: string | null) {
  return safeAction(async () => {
    const { supabase } = await requireAdmin();
    let companyId: string | null = null;
    if (jobId) {
      const { data: job } = await supabase.from('jobs').select('company_id').eq('id', jobId).maybeSingle();
      companyId = (job?.company_id as string | undefined) ?? null;
    }
    const { error } = await supabase
      .from('selection_processes')
      .update({ job_id: jobId, company_id: companyId, updated_at: new Date().toISOString() })
      .eq('id', processId);
    if (error) return { error: error.message };
    revalidatePath('/admin/procesos');
    return { ok: true as const };
  });
}

// ============ ETAPAS ============

export async function crearEtapaAction(datos: {
  name: string;
  color: string;
  base_stage: Stage;
  company_id: string | null;
}) {
  return safeAction(async () => {
    const { supabase } = await requireAdmin();
    const nombre = datos.name.trim();
    if (nombre.length < 2) return { error: 'Escribe el nombre de la etapa.' };
    if (!STAGES.includes(datos.base_stage)) return { error: 'Tipo de etapa no válido.' };

    // Se coloca justo antes de las de cierre (Contratado / Descartado).
    const { data: ultimas } = await supabase
      .from('process_stage_defs')
      .select('position, base_stage')
      .or(datos.company_id ? `company_id.is.null,company_id.eq.${datos.company_id}` : 'company_id.is.null')
      .order('position');
    const abiertas = (ultimas ?? []).filter((e) => e.base_stage !== 'hired' && e.base_stage !== 'rejected');
    const posicion = abiertas.length ? Math.max(...abiertas.map((e) => e.position)) + 1 : 0;

    const { error } = await supabase.from('process_stage_defs').insert({
      name: nombre,
      color: datos.color || 'zinc',
      base_stage: datos.base_stage,
      company_id: datos.company_id,
      position: posicion,
    });
    if (error) return { error: error.message };
    revalidatePath('/admin/procesos');
    return { ok: true as const };
  });
}

export async function renombrarEtapaAction(id: string, name: string, color?: string) {
  return safeAction(async () => {
    const { supabase } = await requireAdmin();
    if (name.trim().length < 2) return { error: 'Escribe el nombre de la etapa.' };
    const { error } = await supabase
      .from('process_stage_defs')
      .update({ name: name.trim(), ...(color ? { color } : {}) })
      .eq('id', id);
    if (error) return { error: error.message };
    revalidatePath('/admin/procesos');
    return { ok: true as const };
  });
}

/** Intercambia la posición de una etapa con su vecina. */
export async function moverEtapaAction(id: string, direccion: 'izquierda' | 'derecha', visibles: string[]) {
  return safeAction(async () => {
    const { supabase } = await requireAdmin();
    const i = visibles.indexOf(id);
    const j = direccion === 'izquierda' ? i - 1 : i + 1;
    if (i < 0 || j < 0 || j >= visibles.length) return { ok: true as const };
    // Reescribe las posiciones de las visibles de 10 en 10, con el cambio hecho.
    const orden = [...visibles];
    [orden[i], orden[j]] = [orden[j], orden[i]];
    for (let k = 0; k < orden.length; k++) {
      const { error } = await supabase.from('process_stage_defs').update({ position: k * 10 }).eq('id', orden[k]);
      if (error) return { error: error.message };
    }
    revalidatePath('/admin/procesos');
    return { ok: true as const };
  });
}

export async function borrarEtapaAction(id: string) {
  return safeAction(async () => {
    const { supabase } = await requireAdmin();
    const { count } = await supabase
      .from('selection_processes')
      .select('id', { count: 'exact', head: true })
      .eq('stage_def_id', id);
    if ((count ?? 0) > 0) return { error: 'Hay candidatos en esta etapa: muévelos antes de borrarla.' };
    const { error } = await supabase.from('process_stage_defs').delete().eq('id', id);
    if (error) return { error: error.message };
    revalidatePath('/admin/procesos');
    return { ok: true as const };
  });
}

// ============ EVALUACIONES ============

export async function crearEvaluacionAction(datos: {
  process_id: string;
  title: string;
  score?: number | null;
  notes?: string;
  file_path?: string | null;
  file_name?: string | null;
}) {
  return safeAction(async () => {
    const { user, supabase } = await requireAdmin();
    if (!datos.title.trim()) return { error: 'Escribe qué evaluación es.' };
    if (datos.file_path && !datos.file_path.startsWith(`procesos/${datos.process_id}/`)) {
      return { error: 'Ruta de archivo no válida' };
    }
    const { error } = await supabase.from('process_evaluations').insert({
      process_id: datos.process_id,
      title: datos.title.trim(),
      score: datos.score ?? null,
      notes: datos.notes?.trim() || null,
      file_path: datos.file_path ?? null,
      file_name: datos.file_name ?? null,
      created_by: user.id,
    });
    if (error) {
      await borrarPrivado(supabase, 'expedientes', datos.file_path);
      return { error: error.message };
    }
    revalidatePath('/admin/procesos');
    return { ok: true as const };
  });
}

export async function borrarEvaluacionAction(id: string) {
  return safeAction(async () => {
    const { supabase } = await requireAdmin();
    const { data, error } = await supabase
      .from('process_evaluations')
      .delete()
      .eq('id', id)
      .select('file_path')
      .single();
    if (error) return { error: error.message };
    await borrarPrivado(supabase, 'expedientes', data.file_path as string | null);
    revalidatePath('/admin/procesos');
    return { ok: true as const };
  });
}
