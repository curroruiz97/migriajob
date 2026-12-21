import 'server-only';
import { variantesDePais } from '@/components/ui/country-flag';

import { createClient } from '@/lib/supabase/server';
import type { Database } from '@/lib/supabase/types';
import { findSynonymGroups } from '@/lib/job-synonyms';

type Candidate = Database['public']['Tables']['candidates']['Row'];

// ============================================
// CANDIDATES (públicos) — foco del marketplace
// ============================================

/**
 * Columnas que se pueden servir en las páginas públicas de perfiles.
 *
 * POR QUÉ ESTA LISTA EXISTE. La política de acceso de `candidates` es por
 * FILA: quien puede leer un perfil público puede leer la fila entera. Con
 * `select('*')` el servidor enviaba al navegador el email, el teléfono, el
 * tipo y número de documento, la fecha de nacimiento y el enlace al CV de
 * cada candidato. La página no los pintaba, pero viajaban en la respuesta y
 * los podía sacar cualquiera sin tener cuenta. Eran datos identificativos de
 * más de mil personas.
 *
 * Aquí van SOLO las columnas que las páginas públicas usan de verdad. Las
 * sensibles, además, tienen revocado el permiso para la clave pública
 * (migración 0017), así que si alguien vuelve a escribir `select('*')` en una
 * consulta anónima, la base de datos la rechaza en lugar de filtrar.
 *
 * NO añadas aquí email, phone, document_type, document_number, date_of_birth
 * ni cv_url. Las empresas con sesión los siguen viendo por otras consultas.
 */
const COLUMNAS_PERFIL_PUBLICO = [
  'id', 'profile_id', 'slug', 'is_public', 'verified', 'is_imported',
  'full_name', 'headline', 'current_role', 'bio', 'avatar_url',
  'intro_video_url', 'skills', 'languages', 'education', 'experience',
  'years_experience', 'availability', 'available_from', 'start_availability',
  'desired_salary_min', 'desired_salary_max', 'modality', 'open_to_remote',
  'open_to_relocate', 'willing_to_relocate', 'preferred_locations',
  'commute_radius_km', 'location_city', 'location_country', 'location_lat',
  'location_lng', 'country_of_origin', 'years_in_spain', 'work_permit',
  'has_nie', 'has_tie', 'homologation', 'spanish',
  'linkedin_url', 'github_url', 'portfolio_url', 'website_url',
  'views_count', 'created_at', 'updated_at', 'recruitment_source',
].join(', ');

export async function getFeaturedProfiles(): Promise<Candidate[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from('candidates')
    .select(COLUMNAS_PERFIL_PUBLICO)
    .eq('is_public', true)
    .eq('availability', 'open')
    .order('views_count', { ascending: false })
    .order('updated_at', { ascending: false })
    .limit(6);
  // `as unknown` porque la lista de columnas se arma en tiempo de ejecución y
  // el cliente tipado de Supabase no puede deducir la forma del resultado.
  return (data ?? []) as unknown as Candidate[];
}

export type ProfileFilters = {
  q?: string;
  availability?: 'open' | 'passive' | 'closed';
  workMode?: 'remote' | 'hybrid' | 'on_site';
  experienceMin?: number;
  experienceMax?: number;
  city?: string;
  skills?: string[];
  salaryMin?: number;
  page?: number;
  perPage?: number;
  // Filtros nicho-latino
  countryOrigin?: string;
  workPermit?: 'eu_citizen' | 'permanent' | 'temporary' | 'in_application' | 'needs_sponsorship';
  hasNie?: boolean;
  homologation?: 'verified' | 'in_progress' | 'not_required' | 'not_started';
  verified?: boolean;
  inSpain?: boolean;
  /**
   * Solo perfiles tocados después de esta fecha (ISO). Lo usa el aviso de
   * búsquedas guardadas para preguntar "qué hay nuevo desde la última vez".
   */
  updatedAfter?: string;
  /**
   * Incluir candidatos no públicos (privados / importados). Solo tiene efecto
   * real para usuarios con rol `admin` (la RLS bloquea el resto). Lo usa el
   * panel /admin/candidatos para mostrar los leads importados.
   */
  includeNonPublic?: boolean;
};

/**
 * Devuelve variantes del término de búsqueda para que ILIKE encuentre
 * coincidencias incluso si:
 *   - el usuario busca masculino y el candidato tiene femenino (o viceversa)
 *   - se trata de singular ↔ plural
 *   - se usa una variante regional del mismo puesto (chef ↔ cocinero,
 *     camarero ↔ mesero ↔ mozo, fregaplatos ↔ lavalozas, etc.) — ver
 *     `lib/job-synonyms.ts`.
 *
 * Estrategia: expande el término con sinónimos (si los hay) y aplica un
 * stem morfológico básico en español para que el ILIKE matchee la raíz.
 *
 * Ejemplos:
 *   "cocinero"   → ["cocinero", "cocin", "chef", "cheff", "cuoco", ...]
 *   "mesero"     → ["mesero", "meser", "camarero", "mozo", "waiter", ...]
 *   "camarero parrilla" → ["camarero parrilla", "camarer parrill", "mesero parrilla", ...]
 *   "Sumiller"   → ["sumiller", "sumill", "sommelier", "enologo", ...]
 */
function buildSearchVariants(input: string): string[] {
  const cleaned = input
    .trim()
    .toLowerCase()
    .replace(/[%_,'"]/g, ' ') // escape de SQL wildcards y comillas
    .replace(/\s+/g, ' ');
  if (!cleaned) return [];

  const stemWord = (w: string): string =>
    w
      .replace(/(ciones)$/, 'cion')
      .replace(/(idades|edades)$/, 'idad')
      .replace(/(es|as|os)$/, '')
      .replace(/(a|o|e)$/, '');

  const variants = new Set<string>();

  // 1) Empieza con el término que escribió el usuario + su raíz.
  const addWithStem = (raw: string) => {
    const t = raw.trim().toLowerCase();
    if (!t) return;
    variants.add(t);
    const stemmed = t.split(' ').map(stemWord).join(' ').trim();
    if (stemmed.length >= 3 && stemmed !== t) variants.add(stemmed);
  };
  addWithStem(cleaned);

  // 2) Expande con sinónimos del sector servicios / hostelería
  //    (variantes ES + LATAM).
  for (const group of findSynonymGroups(cleaned)) {
    for (const syn of group) addWithStem(syn);
  }

  return [...variants];
}

export type ProfileSearchResult = { items: Candidate[]; total: number; perPage: number };

export async function searchProfiles(
  filters: ProfileFilters = {}
): Promise<ProfileSearchResult> {
  const supabase = await createClient();
  return buscarCandidatos(supabase, filters);
}

/**
 * El cuerpo de la búsqueda, separado para poder ejecutarlo con OTRO cliente.
 *
 * Lo necesita el aviso de búsquedas guardadas: se ejecuta sin sesión, con el
 * cliente de servicio, y hasta ahora no aplicaba los filtros de la búsqueda
 * —se limitaba a contar todos los perfiles actualizados—, así que avisaba de
 * perfiles que no tenían nada que ver con lo que esa empresa buscaba.
 *
 * Mismo código para las dos cosas: si mañana se añade un filtro a la pantalla,
 * las alertas lo respetan sin que nadie se acuerde de tocarlas.
 */
// biome-ignore lint/suspicious/noExplicitAny: el cliente tipado y el de
// servicio no comparten tipo, y aquí solo se encadenan filtros de PostgREST.
export async function buscarCandidatos(
  supabase: any,
  filters: ProfileFilters = {}
): Promise<ProfileSearchResult> {
  const perPage = Math.min(filters.perPage ?? 20, 100);
  const offset = ((filters.page ?? 1) - 1) * perPage;

  let q = supabase.from('candidates').select(COLUMNAS_PERFIL_PUBLICO, { count: 'exact' });
  if (!filters.includeNonPublic) q = q.eq('is_public', true);

  if (filters.availability) q = q.eq('availability', filters.availability);
  if (filters.experienceMin != null) q = q.gte('years_experience', filters.experienceMin);
  if (filters.experienceMax != null) q = q.lte('years_experience', filters.experienceMax);
  if (filters.city) q = q.ilike('location_city', `%${filters.city}%`);
  if (filters.salaryMin != null) q = q.gte('desired_salary_min', filters.salaryMin);
  if (filters.countryOrigin) {
    // El país está guardado a veces como código («PE») y a veces como nombre
    // («Perú»). Y quien no lo puso, o eligió «Otra», cuenta por el país donde
    // vive, igual que en la bandera (ver paisDeOrigen); España no cuenta.
    const lista = variantesDePais(filters.countryOrigin)
      .map((v) => `"${v.replace(/"/g, '')}"`)
      .join(',');
    const porOrigen = `country_of_origin.in.(${lista})`;
    q =
      filters.countryOrigin.toUpperCase() === 'ES'
        ? q.or(porOrigen)
        : q.or(
            `${porOrigen},and(country_of_origin.is.null,location_country.in.(${lista})),and(country_of_origin.eq.Otra,location_country.in.(${lista}))`
          );
  }
  if (filters.workPermit) q = q.eq('work_permit', filters.workPermit);
  if (filters.hasNie) q = q.eq('has_nie', true);
  if (filters.homologation) q = q.eq('homologation', filters.homologation);
  if (filters.verified) q = q.eq('verified', true);
  if (filters.inSpain) q = q.eq('location_country', 'España');
  if (filters.updatedAfter) q = q.gt('updated_at', filters.updatedAfter);

  // Búsqueda flexible:
  //  - tolerante a género (cocinero ↔ cocinera ↔ cocineros ↔ cocineras)
  //  - tolerante a plural (camarero ↔ camareros)
  //  - case-insensitive y sin tener que ser exact
  // Estrategia: genera variantes del término (incluyendo su raíz tras quitar
  // sufijos típicos en español) y aplica ILIKE sobre las columnas de texto
  // relevantes con un OR.
  if (filters.q && filters.q.trim().length > 0) {
    const raw = filters.q.trim().toLowerCase();
    const variants = buildSearchVariants(filters.q);
    if (variants.length > 0) {
      const conditions = variants.flatMap((v) => [
        `headline.ilike.%${v}%`,
        `current_role.ilike.%${v}%`,
        `bio.ilike.%${v}%`,
      ]);
      // Búsqueda directa por nombre, email y teléfono (sin variantes
      // morfológicas: aquí el usuario busca un dato exacto/personal).
      conditions.push(`full_name.ilike.%${raw}%`);
      conditions.push(`email.ilike.%${raw}%`);
      conditions.push(`phone.ilike.%${raw}%`);
      q = q.or(conditions.join(','));
    }
  }

  const { data, count } = await q
    .order('updated_at', { ascending: false })
    .range(offset, offset + perPage - 1);

  return { items: (data ?? []) as unknown as Candidate[], total: count ?? 0, perPage };
}

export async function getProfileBySlug(slug: string): Promise<Candidate | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from('candidates')
    .select(COLUMNAS_PERFIL_PUBLICO)
    .eq('slug', slug)
    .eq('is_public', true)
    .maybeSingle();
  return (data as unknown as Candidate) ?? null;
}

export async function incrementProfileViews(candidateId: string) {
  // Usa RPC si tuvieras función o lo dejamos como fire-and-forget UPDATE
  const supabase = await createClient();
  // Lectura previa para incrementar (no atómico pero suficiente para demo).
  const { data: existing } = await supabase
    .from('candidates')
    .select('views_count')
    .eq('id', candidateId)
    .maybeSingle();
  if (existing) {
    await supabase
      .from('candidates')
      .update({ views_count: (existing.views_count ?? 0) + 1 })
      .eq('id', candidateId);
  }
}

// ============================================
// PROFILES / AUTH
// ============================================

export async function getProfile(userId: string) {
  const supabase = await createClient();
  const { data } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle();
  return data;
}

export async function getCandidateByProfile(profileId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from('candidates')
    .select('*')
    .eq('profile_id', profileId)
    .maybeSingle();
  return data as Candidate | null;
}

// ============================================
// EMPLOYER — favoritos, notas, tags
// ============================================

export async function getEmployerFavorites(employerId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from('favorites')
    .select('*, candidate:candidates(*)')
    .eq('employer_id', employerId)
    .order('created_at', { ascending: false });
  return ((data ?? []) as unknown as Array<{ id: string; candidate_id: string; employer_id: string; created_at: string; candidate: Candidate }>).map(
    (r) => ({
      favorite: { id: r.id, candidateId: r.candidate_id, employerId: r.employer_id, createdAt: r.created_at },
      candidate: r.candidate,
    })
  );
}

export async function isFavorited(employerId: string, candidateId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from('favorites')
    .select('id')
    .eq('employer_id', employerId)
    .eq('candidate_id', candidateId)
    .maybeSingle();
  return !!data;
}

export async function getCandidateNotes(employerId: string, candidateId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from('candidate_notes')
    .select('*')
    .eq('employer_id', employerId)
    .eq('candidate_id', candidateId)
    .order('created_at', { ascending: false });
  return data ?? [];
}

export async function getCandidateTags(employerId: string, candidateId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from('candidate_tags')
    .select('*')
    .eq('employer_id', employerId)
    .eq('candidate_id', candidateId);
  return data ?? [];
}

// ============================================
// SELECTION PROCESSES (kanban)
// ============================================

export async function getEmployerProcesses(employerId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from('selection_processes')
    .select('*, candidate:candidates(*)')
    .eq('employer_id', employerId)
    .order('updated_at', { ascending: false });
  return ((data ?? []) as unknown as Array<Database['public']['Tables']['selection_processes']['Row'] & { candidate: Candidate }>).map(
    (r) => ({
      process: {
        id: r.id,
        employerId: r.employer_id,
        companyId: r.company_id,
        jobId: r.job_id,
        candidateId: r.candidate_id,
        stage: r.stage,
        notes: r.notes,
        createdAt: new Date(r.created_at),
        updatedAt: new Date(r.updated_at),
      },
      candidate: r.candidate,
    })
  );
}

// ============================================
// MESSAGES
// ============================================

export async function getConversations(userId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from('conversations')
    .select('*')
    .or(`employer_id.eq.${userId},candidate_id.eq.${userId}`)
    .order('last_message_at', { ascending: false });
  return data ?? [];
}

export async function getConversationMessages(conversationId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from('messages')
    .select('*')
    .eq('conversation_id', conversationId)
    .order('created_at');
  return data ?? [];
}

// ============================================
// JOBS
// ============================================

export async function getPublishedJobs(opts?: { limit?: number; offset?: number }) {
  const supabase = await createClient();
  const limit = opts?.limit ?? 50;
  const offset = opts?.offset ?? 0;
  const { data } = await supabase
    .from('jobs')
    .select('*')
    .eq('status', 'published')
    .order('published_at', { ascending: false })
    .range(offset, offset + limit - 1);
  return data ?? [];
}

export async function getJobBySlug(slug: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from('jobs')
    .select('*, company:companies(*)')
    .eq('slug', slug)
    .eq('status', 'published')
    .maybeSingle();
  return data;
}

// ============================================
// EMPLOYER METRICS (para dashboard)
// ============================================

export async function getEmployerMetrics(employerId: string) {
  const supabase = await createClient();
  const [favsCount, processesData, totalCandidates] = await Promise.all([
    supabase.from('favorites').select('*', { count: 'exact', head: true }).eq('employer_id', employerId),
    supabase.from('selection_processes').select('stage').eq('employer_id', employerId),
    supabase.from('candidates').select('*', { count: 'exact', head: true }).eq('is_public', true),
  ]);

  const stageCounts: Record<string, number> = {
    new: 0, contacted: 0, interview: 0, offer: 0, hired: 0, rejected: 0,
  };
  for (const row of processesData.data ?? []) {
    stageCounts[row.stage] = (stageCounts[row.stage] ?? 0) + 1;
  }

  return {
    favoritesCount: favsCount.count ?? 0,
    totalCandidates: totalCandidates.count ?? 0,
    pipeline: {
      new: stageCounts.new,
      contacted: stageCounts.contacted,
      interview: stageCounts.interview,
      offer: stageCounts.offer,
      hired: stageCounts.hired,
      rejected: stageCounts.rejected,
    },
  };
}

// ============================================
// NOTIFICATIONS
// ============================================

export async function getNotifications(userId: string, opts?: { onlyUnread?: boolean; limit?: number }) {
  const supabase = await createClient();
  let q = supabase.from('notifications').select('*').eq('user_id', userId);
  if (opts?.onlyUnread) q = q.is('read_at', null);
  const { data } = await q
    .order('created_at', { ascending: false })
    .limit(opts?.limit ?? 50);
  return data ?? [];
}

export async function getUnreadNotificationsCount(userId: string) {
  const supabase = await createClient();
  const { count } = await supabase
    .from('notifications')
    .select('*', { count: 'exact', head: true })
    .eq('user_id', userId)
    .is('read_at', null);
  return count ?? 0;
}

// ============================================
// SAVED SEARCHES
// ============================================

export async function getSavedSearches(userId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from('saved_searches')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });
  return data ?? [];
}

// ============================================
// PIPELINE STAGES
// ============================================

export async function getPipelineStages(employerId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from('pipeline_stages')
    .select('*')
    .eq('employer_id', employerId)
    .order('position');
  return data ?? [];
}

// ============================================
// PROFILE COMPLETENESS & MATCH SCORE (RPC)
// ============================================

export async function getProfileCompleteness(candidateId: string): Promise<number> {
  const supabase = await createClient();
  const { data } = await supabase.rpc('profile_completeness', { p_candidate_id: candidateId });
  return Number(data ?? 0);
}

export async function getMatchScore(candidateId: string, jobId: string): Promise<number> {
  const supabase = await createClient();
  const { data } = await supabase.rpc('compute_match_score', {
    p_candidate_id: candidateId,
    p_job_id: jobId,
  });
  return Number(data ?? 0);
}

// ============================================
// CANDIDATE SKILLS / LANGUAGES detallados
// ============================================

export async function getCandidateDetailedSkills(candidateId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from('candidate_skills')
    .select('*')
    .eq('candidate_id', candidateId)
    .order('skill');
  return data ?? [];
}

export async function getCandidateMcerLanguages(candidateId: string) {
  const supabase = await createClient();
  const { data } = await supabase.from('candidate_languages').select('*').eq('candidate_id', candidateId);
  return data ?? [];
}
