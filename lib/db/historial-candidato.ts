import 'server-only';

import { createClient } from '@/lib/supabase/server';
import { JOURNEY_STAGES } from '@/lib/journey-stages';

/**
 * Historial de un candidato para el equipo (ajustes de Talnet, puntos 13 y
 * 15): candidaturas, procesos de selección, expediente etapa a etapa y notas,
 * en una sola línea de tiempo.
 */

export type EventoHistorial = {
  fecha: string;
  tipo: 'candidatura' | 'proceso' | 'expediente' | 'nota';
  texto: string;
  detalle?: string | null;
  href?: string;
};

const ESTADO_CANDIDATURA: Record<string, string> = {
  submitted: 'Recibida',
  reviewing: 'En revisión',
  shortlisted: 'Preseleccionada',
  rejected: 'Descartada',
  hired: 'Contratado',
  withdrawn: 'Retirada',
};

function uno<T>(v: T | T[] | null | undefined): T | null {
  return Array.isArray(v) ? (v[0] ?? null) : (v ?? null);
}

export type SituacionCandidato = {
  expediente: { id: string; etapa: string; numero: number; outcome: string } | null;
  procesos: number;
  candidaturasAbiertas: number;
};

export async function cargarSituaciones(candidateIds: string[]): Promise<Map<string, SituacionCandidato>> {
  const mapa = new Map<string, SituacionCandidato>();
  if (candidateIds.length === 0) return mapa;
  const supabase = await createClient();
  const [{ data: jj }, { data: pp }, { data: aa }] = await Promise.all([
    supabase
      .from('candidate_journey')
      .select('id, candidate_id, current_stage, outcome, updated_at')
      .in('candidate_id', candidateIds)
      .order('updated_at', { ascending: false }),
    supabase.from('selection_processes').select('candidate_id').in('candidate_id', candidateIds),
    supabase
      .from('applications')
      .select('candidate_id, status')
      .in('candidate_id', candidateIds)
      .in('status', ['submitted', 'reviewing', 'shortlisted']),
  ]);
  const base = (): SituacionCandidato => ({ expediente: null, procesos: 0, candidaturasAbiertas: 0 });
  for (const j of jj ?? []) {
    const s = mapa.get(j.candidate_id) ?? base();
    if (!s.expediente) {
      const etapa = JOURNEY_STAGES.find((e) => e.key === j.current_stage);
      s.expediente = { id: j.id, etapa: etapa?.short ?? j.current_stage, numero: etapa?.number ?? 0, outcome: j.outcome };
    }
    mapa.set(j.candidate_id, s);
  }
  for (const p of pp ?? []) {
    const s = mapa.get(p.candidate_id) ?? base();
    s.procesos++;
    mapa.set(p.candidate_id, s);
  }
  for (const a of aa ?? []) {
    const s = mapa.get(a.candidate_id) ?? base();
    s.candidaturasAbiertas++;
    mapa.set(a.candidate_id, s);
  }
  return mapa;
}

export async function cargarHistorial(candidateId: string): Promise<EventoHistorial[]> {
  const supabase = await createClient();
  const [{ data: apps }, { data: procs }, { data: journeys }, { data: notas }] = await Promise.all([
    supabase
      .from('applications')
      .select('id, status, created_at, proposed_by, job:jobs(title, company:companies(name))')
      .eq('candidate_id', candidateId),
    supabase
      .from('selection_processes')
      .select('id, created_at, updated_at, job:jobs(title), stage:process_stage_defs(name), company:companies(name)')
      .eq('candidate_id', candidateId),
    supabase.from('candidate_journey').select('id, position, employer_company').eq('candidate_id', candidateId),
    supabase
      .from('candidate_notes')
      .select('body, created_at, author:profiles!candidate_notes_employer_id_fkey(full_name)')
      .eq('candidate_id', candidateId),
  ]);

  const eventos: EventoHistorial[] = [];

  for (const a of apps ?? []) {
    const job = uno(a.job as unknown as { title: string; company: { name: string } | { name: string }[] | null });
    const empresa = uno(job?.company ?? null)?.name;
    eventos.push({
      fecha: a.created_at,
      tipo: 'candidatura',
      texto: `${a.proposed_by ? 'Propuesto por el equipo para' : 'Se inscribe en'} «${job?.title ?? 'oferta'}»`,
      detalle: [empresa, `Estado: ${ESTADO_CANDIDATURA[a.status] ?? a.status}`].filter(Boolean).join(' · '),
      href: `/admin/solicitudes/${a.id}`,
    });
  }

  for (const p of procs ?? []) {
    const job = uno(p.job as unknown as { title: string } | null);
    const etapa = uno(p.stage as unknown as { name: string } | null);
    const empresa = uno(p.company as unknown as { name: string } | null);
    eventos.push({
      fecha: p.created_at,
      tipo: 'proceso',
      texto: `Entra en el proceso de selección${job ? ` de «${job.title}»` : ''}`,
      detalle: [empresa?.name, etapa ? `Etapa actual: ${etapa.name}` : null].filter(Boolean).join(' · '),
      href: '/admin/procesos',
    });
  }

  const idsExp = (journeys ?? []).map((j) => j.id);
  if (idsExp.length > 0) {
    const { data: hist } = await supabase
      .from('journey_stage_history')
      .select('journey_id, stage, notes, created_at')
      .in('journey_id', idsExp);
    const datos = new Map((journeys ?? []).map((j) => [j.id, j]));
    for (const h of hist ?? []) {
      const etapa = JOURNEY_STAGES.find((s) => s.key === h.stage);
      const j = datos.get(h.journey_id);
      eventos.push({
        fecha: h.created_at,
        tipo: 'expediente',
        texto: `Expediente: ${etapa?.number ?? ''}. ${etapa?.short ?? h.stage}`,
        detalle: [j?.employer_company, j?.position, h.notes].filter(Boolean).join(' · ') || null,
        href: `/admin/expedientes/${h.journey_id}`,
      });
    }
  }

  for (const n of notas ?? []) {
    const autor = uno(n.author as unknown as { full_name: string | null } | null);
    eventos.push({
      fecha: n.created_at,
      tipo: 'nota',
      texto: `Nota${autor?.full_name ? ` de ${autor.full_name}` : ''}`,
      detalle: n.body,
    });
  }

  return eventos.sort((a, b) => b.fecha.localeCompare(a.fecha));
}
