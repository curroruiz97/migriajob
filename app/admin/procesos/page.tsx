import { paisDeOrigen } from '@/components/ui/country-flag';
import Link from 'next/link';
import { Download } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { firmarRutas } from '@/lib/storage/privado';
import { ProcessKanban, type EtapaTablero, type ProcesoTablero } from '@/components/admin/process-kanban';
import { Button } from '@/components/ui/button';

export const metadata = { title: 'Mis procesos' };

/**
 * Procesos de selección (ajustes de Talnet, punto 7).
 *
 * El equipo ve todos, puede filtrar por empresa cliente y editar las etapas:
 * las generales valen para todas las empresas y cada empresa puede tener
 * etapas extra. Cada candidato admite evaluaciones con archivo. La empresa
 * ve la etapa de los suyos en «Mis incorporaciones» y recibe un aviso en
 * cada cambio.
 */
export default async function ProcessesPage({ searchParams }: { searchParams: Promise<{ empresa?: string }> }) {
  const { empresa } = await searchParams;
  const supabase = await createClient();

  let q = supabase
    .from('selection_processes')
    .select(
      `id, candidate_id, company_id, job_id, stage, stage_def_id, notes, updated_at,
       candidate:candidates(id, slug, full_name, avatar_url, headline, current_role, location_city, location_country, country_of_origin),
       job:jobs(title), company:companies(name)`
    )
    .order('updated_at', { ascending: false });
  if (empresa) q = q.eq('company_id', empresa);

  const [{ data: procesos }, { data: defs }, { data: empresas }, { data: ofertas }] = await Promise.all([
    q,
    supabase
      .from('process_stage_defs')
      .select('id, name, color, position, base_stage, company_id')
      .or(empresa ? `company_id.is.null,company_id.eq.${empresa}` : 'company_id.is.null')
      .order('position'),
    supabase.from('companies').select('id, name').order('name'),
    supabase
      .from('jobs')
      .select('id, title, company:companies(name)')
      .in('status', ['published', 'draft', 'paused'])
      .order('created_at', { ascending: false }),
  ]);

  const ids = (procesos ?? []).map((p) => p.id);
  const { data: evaluaciones } = ids.length
    ? await supabase
        .from('process_evaluations')
        .select('id, process_id, title, score, notes, file_path, file_name, created_at')
        .in('process_id', ids)
        .order('created_at', { ascending: false })
    : { data: [] as Array<{ id: string; process_id: string; title: string; score: number | null; notes: string | null; file_path: string | null; file_name: string | null; created_at: string }> };
  const enlaces = await firmarRutas('expedientes', (evaluaciones ?? []).map((e) => e.file_path));

  const etapas: EtapaTablero[] = (defs ?? []).map((d) => ({
    id: d.id,
    name: d.name,
    color: d.color,
    base_stage: d.base_stage,
    propia: d.company_id !== null,
  }));
  const idsEtapas = new Set(etapas.map((e) => e.id));
  const etapaPorBase = (base: string) => etapas.find((e) => e.base_stage === base && !e.propia)?.id ?? etapas[0]?.id;

  const uno = <T,>(v: T | T[] | null): T | null => (Array.isArray(v) ? (v[0] ?? null) : v);

  const items: ProcesoTablero[] = (procesos ?? []).map((p) => {
    const c = uno(p.candidate as unknown as {
      id: string; slug: string | null; full_name: string | null; avatar_url: string | null;
      headline: string | null; current_role: string | null; location_city: string | null;
      location_country: string | null; country_of_origin: string | null;
    } | null);
    const job = uno(p.job as unknown as { title: string } | null);
    const comp = uno(p.company as unknown as { name: string } | null);
    return {
      id: p.id,
      etapaId: p.stage_def_id && idsEtapas.has(p.stage_def_id) ? p.stage_def_id : (etapaPorBase(p.stage) ?? ''),
      candidateSlug: c?.slug ?? null,
      candidateName: c?.full_name ?? c?.headline ?? 'Candidato',
      candidateAvatarUrl: c?.avatar_url ?? null,
      candidateHeadline: c?.headline ?? c?.current_role ?? null,
      candidateCountry: paisDeOrigen(c?.country_of_origin, c?.location_country),
      candidateLocation: [c?.location_city, c?.location_country].filter(Boolean).join(', '),
      jobId: p.job_id,
      jobTitle: job?.title ?? null,
      companyName: comp?.name ?? null,
      notes: p.notes ?? null,
      evaluaciones: (evaluaciones ?? [])
        .filter((e) => e.process_id === p.id)
        .map((e) => ({
          id: e.id,
          title: e.title,
          score: e.score != null ? Number(e.score) : null,
          notes: e.notes,
          file_name: e.file_name,
          url: e.file_path ? enlaces[e.file_path] ?? null : null,
          created_at: e.created_at,
        })),
    };
  });

  const listaOfertas = ((ofertas ?? []) as unknown as Array<{ id: string; title: string; company: { name: string } | { name: string }[] | null }>).map(
    (o) => ({ id: o.id, title: o.title, company: uno(o.company)?.name ?? null })
  );
  const empresaActual = (empresas ?? []).find((e) => e.id === empresa);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Procesos de selección</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Arrastra candidatos entre etapas; la empresa recibe un aviso en cada cambio. Total:{' '}
            <strong>{items.length}</strong>.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <form className="flex items-center gap-2">
            <select
              name="empresa"
              defaultValue={empresa ?? ''}
              className="h-9 rounded-lg border border-border bg-surface px-2 text-sm"
              aria-label="Empresa"
            >
              <option value="">Todas las empresas</option>
              {(empresas ?? []).map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name}
                </option>
              ))}
            </select>
            <Button type="submit" variant="outline" size="sm">
              Filtrar
            </Button>
            {empresa && (
              <Link href="/admin/procesos" className="text-xs text-muted-foreground hover:underline">
                Quitar
              </Link>
            )}
          </form>
          <Button asChild variant="outline" size="sm">
            <a href="/admin/procesos/export" download>
              <Download className="mr-1.5 h-3.5 w-3.5" />
              Exportar CSV
            </a>
          </Button>
        </div>
      </div>

      <ProcessKanban
        key={empresa ?? 'todas'}
        items={items}
        etapas={etapas}
        ofertas={listaOfertas}
        empresa={empresaActual ? { id: empresaActual.id, name: empresaActual.name } : null}
      />
    </div>
  );
}
