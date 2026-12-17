import Link from 'next/link';
import { ChevronRight, Inbox, MapPin, Briefcase } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { es } from 'date-fns/locale';
import { createClient } from '@/lib/supabase/server';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/empty-state';
import { RealtimeApplicationsToast } from '@/components/admin/realtime-applications-toast';
import { esDelEquipo } from '@/lib/auth/solo-equipo';

export const metadata = { title: 'Solicitudes' };

const STATUS_LABEL: Record<string, { label: string; tone: 'success' | 'warning' | 'soft' | 'destructive' }> = {
  submitted: { label: 'Nueva', tone: 'warning' },
  reviewing: { label: 'En revisión', tone: 'soft' },
  shortlisted: { label: 'Preseleccionada', tone: 'success' },
  rejected: { label: 'Descartada', tone: 'destructive' },
  hired: { label: 'Contratada', tone: 'success' },
  withdrawn: { label: 'Retirada', tone: 'soft' },
};

interface Row {
  id: string;
  status: string;
  created_at: string;
  job: { id: string; title: string; location: string | null; company?: { name: string } | null } | null;
  candidate:
    | { id: string; slug: string | null; profile_id: string; headline: string | null; current_role: string | null; avatar_url: string | null; location_city: string | null; years_experience: number | null; full_name?: string | null; profile: { full_name: string | null } | null }
    | null;
}

const SELECT_SOLICITUD = `
  id, status, created_at,
  job:jobs(id, title, location, company:companies(name)),
  candidate:candidates(
    id, slug, profile_id, headline, current_role, avatar_url,
    location_city, years_experience, full_name,
    profile:profiles(full_name)
  )
`;

export default async function SolicitudesPage({
  searchParams,
}: {
  searchParams: Promise<{ oferta?: string; estado?: string }>;
}) {
  const params = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  // El equipo de Talnet lleva la selección de todos los clientes: ve todas
  // las solicitudes, con filtro por oferta y estado.
  if (await esDelEquipo()) {
    let q = supabase.from('applications').select(SELECT_SOLICITUD).order('created_at', { ascending: false }).limit(300);
    if (params.oferta) q = q.eq('job_id', params.oferta);
    if (params.estado) q = q.eq('status', params.estado as 'submitted');
    const [{ data }, { data: ofertas }] = await Promise.all([
      q,
      supabase.from('jobs').select('id, title').order('created_at', { ascending: false }),
    ]);
    return (
      <ListaSolicitudes
        items={(data ?? []) as unknown as Row[]}
        titulo="Solicitudes recibidas"
        descripcion="Todas las candidaturas a las ofertas de todos los clientes. Pulsa sobre una para ver el perfil, escribir, proponerla para otra oferta o abrir su expediente."
        filtros={{ ofertas: (ofertas ?? []) as Array<{ id: string; title: string }>, oferta: params.oferta, estado: params.estado }}
      />
    );
  }

  // Solicitudes recibidas en las ofertas de la empresa del usuario actual.
  const { data: company } = await supabase
    .from('companies')
    .select('id')
    .eq('owner_id', user.id)
    .maybeSingle();

  let items: Row[] = [];
  let companyId: string | null = null;
  if (company) {
    companyId = company.id as string;
    const { data: jobs } = await supabase
      .from('jobs')
      .select('id')
      .eq('company_id', company.id);
    const jobIds = (jobs ?? []).map((j) => j.id as string);

    if (jobIds.length > 0) {
      const { data } = await supabase
        .from('applications')
        .select(`
          id, status, created_at,
          job:jobs(id, title, location),
          candidate:candidates(
            id, slug, profile_id, headline, current_role, avatar_url,
            location_city, years_experience,
            profile:profiles(full_name)
          )
        `)
        .in('job_id', jobIds)
        .order('created_at', { ascending: false });
      items = (data ?? []) as unknown as Row[];
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div>
        <h1 className="font-display text-3xl leading-tight tracking-tight text-foreground">
          Solicitudes recibidas
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Candidatos que se han inscrito a tus ofertas. Pulsa sobre una solicitud
          para ver el perfil completo y escribirles.
        </p>
      </div>

      {/* Suscripción Realtime → toast in-app cuando llega una nueva solicitud */}
      {companyId && <RealtimeApplicationsToast companyId={companyId} />}

      {!company ? (
        <EmptyState
          icon={Inbox}
          title="Completa el perfil de tu empresa"
          description="Necesitas perfil de empresa para empezar a recibir solicitudes."
        />
      ) : items.length === 0 ? (
        <EmptyState
          icon={Inbox}
          title="Todavía no tienes solicitudes"
          description="Cuando un candidato se inscriba a tus ofertas, aparecerá aquí."
        />
      ) : (
        <div className="space-y-2">
          {items.map((a) => {
            const st = STATUS_LABEL[a.status] ?? STATUS_LABEL.submitted;
            const c = a.candidate;
            const name = c?.profile?.full_name || c?.full_name || c?.headline || c?.current_role || 'Candidato';
            const initials = name.split(' ').map((s) => s[0]).slice(0, 2).join('').toUpperCase();
            return (
              <Link
                key={a.id}
                href={`/admin/solicitudes/${a.id}`}
                className="flex items-center gap-3 rounded-2xl border border-border bg-surface p-4 transition-colors hover:bg-muted/40"
              >
                <Avatar className="h-12 w-12 ring-2 ring-background">
                  {c?.avatar_url && <AvatarImage src={c.avatar_url} alt="" />}
                  <AvatarFallback className="bg-primary-soft text-primary">{initials}</AvatarFallback>
                </Avatar>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="truncate text-sm font-semibold text-foreground">{name}</p>
                    <Badge variant={st.tone}>{st.label}</Badge>
                  </div>
                  {a.job && (
                    <p className="mt-0.5 truncate text-xs text-muted-foreground">
                      Oferta: <span className="text-foreground">{a.job.title}</span>
                    </p>
                  )}
                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-muted-foreground">
                    {c?.location_city && (
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3 w-3" /> {c.location_city}
                      </span>
                    )}
                    {c?.years_experience != null && (
                      <span className="inline-flex items-center gap-1">
                        <Briefcase className="h-3 w-3" /> {c.years_experience} años exp.
                      </span>
                    )}
                    <span>
                      {formatDistanceToNow(new Date(a.created_at), { locale: es, addSuffix: true })}
                    </span>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}

/** Lista de solicitudes del equipo, con filtros. */
function ListaSolicitudes({
  items,
  titulo,
  descripcion,
  filtros,
}: {
  items: Row[];
  titulo: string;
  descripcion: string;
  filtros: { ofertas: Array<{ id: string; title: string }>; oferta?: string; estado?: string };
}) {
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div>
        <h1 className="font-display text-3xl leading-tight tracking-tight text-foreground">{titulo}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{descripcion}</p>
      </div>

      <form className="flex flex-col gap-2 sm:flex-row">
        <select
          name="oferta"
          defaultValue={filtros.oferta ?? ''}
          className="flex-1 rounded-lg border border-border bg-surface px-3 py-2 text-sm"
          aria-label="Oferta"
        >
          <option value="">Todas las ofertas</option>
          {filtros.ofertas.map((o) => (
            <option key={o.id} value={o.id}>
              {o.title}
            </option>
          ))}
        </select>
        <select
          name="estado"
          defaultValue={filtros.estado ?? ''}
          className="rounded-lg border border-border bg-surface px-3 py-2 text-sm"
          aria-label="Estado"
        >
          <option value="">Todos los estados</option>
          {Object.entries(STATUS_LABEL).map(([k, v]) => (
            <option key={k} value={k}>
              {v.label}
            </option>
          ))}
        </select>
        <button type="submit" className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground">
          Filtrar
        </button>
      </form>

      <p className="text-xs text-muted-foreground">
        {items.length === 300 ? 'Mostrando las 300 más recientes.' : `${items.length} solicitudes.`}
      </p>

      {items.length === 0 ? (
        <EmptyState icon={Inbox} title="Sin solicitudes" description="No hay solicitudes con estos filtros." />
      ) : (
        <div className="space-y-2">
          {items.map((a) => {
            const st = STATUS_LABEL[a.status] ?? STATUS_LABEL.submitted;
            const c = a.candidate;
            const name = c?.profile?.full_name || c?.full_name || c?.headline || c?.current_role || 'Candidato';
            const initials = name.split(' ').map((s) => s[0]).slice(0, 2).join('').toUpperCase();
            return (
              <Link
                key={a.id}
                href={`/admin/solicitudes/${a.id}`}
                className="flex items-center gap-3 rounded-2xl border border-border bg-surface p-4 transition-colors hover:bg-muted/40"
              >
                <Avatar className="h-12 w-12 ring-2 ring-background">
                  {c?.avatar_url && <AvatarImage src={c.avatar_url} alt="" />}
                  <AvatarFallback className="bg-primary-soft text-primary">{initials}</AvatarFallback>
                </Avatar>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="truncate text-sm font-semibold text-foreground">{name}</p>
                    <Badge variant={st.tone}>{st.label}</Badge>
                  </div>
                  {a.job && (
                    <p className="mt-0.5 truncate text-xs text-muted-foreground">
                      Oferta: <span className="text-foreground">{a.job.title}</span>
                      {a.job.company?.name ? ` · ${a.job.company.name}` : ''}
                    </p>
                  )}
                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-muted-foreground">
                    {c?.location_city && (
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3 w-3" /> {c.location_city}
                      </span>
                    )}
                    <span>{formatDistanceToNow(new Date(a.created_at), { locale: es, addSuffix: true })}</span>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
