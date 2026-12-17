import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  ArrowLeft,
  MapPin,
  Briefcase,
  Mail,
  Phone,
  Globe,
  FileText,
  ExternalLink,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { ApplicantStatusSelect } from '@/components/admin/applicant-status-select';
import { FavoriteButton } from '@/components/admin/favorite-button';
import { StartConversationButton } from '@/components/admin/start-conversation-button';
import { esDelEquipo } from '@/lib/auth/solo-equipo';
import { ProponerOfertaButton } from '@/components/admin/proponer-oferta-button';
import { AbrirExpedienteButton } from '@/components/admin/abrir-expediente-button';
import { FolderOpen, MessageCircle } from 'lucide-react';

export const metadata = { title: 'Solicitud' };

const STATUS_LABEL: Record<string, { label: string; tone: 'success' | 'warning' | 'soft' | 'destructive' }> = {
  submitted: { label: 'Nueva solicitud', tone: 'warning' },
  reviewing: { label: 'En revisión', tone: 'soft' },
  shortlisted: { label: 'Preseleccionada', tone: 'success' },
  rejected: { label: 'Descartada', tone: 'destructive' },
  hired: { label: 'Contratada', tone: 'success' },
  withdrawn: { label: 'Retirada', tone: 'soft' },
};

// Tipos derivados de la respuesta (Supabase devuelve arrays cuando hace embed).
interface ProfileEmbed {
  full_name: string | null;
  phone: string | null;
}
interface CandidateEmbed {
  id: string;
  slug: string | null;
  profile_id: string;
  headline: string | null;
  current_role: string | null;
  bio: string | null;
  avatar_url: string | null;
  cv_url: string | null;
  location_city: string | null;
  location_country: string | null;
  years_experience: number | null;
  skills: string[] | null;
  languages: unknown;
  linkedin_url: string | null;
  github_url: string | null;
  portfolio_url: string | null;
  phone: string | null;
  full_name: string | null;
  profile: ProfileEmbed | ProfileEmbed[] | null;
}
interface JobEmbed {
  id: string;
  title: string;
  company_id: string;
}
interface AppRow {
  id: string;
  status: string;
  created_at: string;
  cover_letter: string | null;
  job: JobEmbed | JobEmbed[] | null;
  candidate: CandidateEmbed | CandidateEmbed[] | null;
}

/** Supabase devuelve arrays para embeds con relación 1:N pero objetos para 1:1.
 *  Por defensa, aceptamos ambos y devolvemos el primer elemento si es array. */
function pickOne<T>(v: T | T[] | null | undefined): T | null {
  if (!v) return null;
  if (Array.isArray(v)) return v[0] ?? null;
  return v;
}

export default async function SolicitudDetallePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: appRaw } = await supabase
    .from('applications')
    .select(`
      id, status, created_at, cover_letter,
      job:jobs(id, title, company_id),
      candidate:candidates(
        id, slug, profile_id, headline, current_role, bio, avatar_url, cv_url,
        location_city, location_country, years_experience, skills, languages,
        linkedin_url, github_url, portfolio_url, phone, full_name,
        profile:profiles(full_name, phone)
      )
    `)
    .eq('id', id)
    .maybeSingle();

  if (!appRaw) notFound();
  const app = appRaw as unknown as AppRow;
  const esEquipo = await esDelEquipo();

  const j = pickOne(app.job);
  const c = pickOne(app.candidate);
  const p = pickOne(c?.profile ?? null);

  // La empresa solo ve las solicitudes de sus ofertas; el equipo, todas.
  if (!esEquipo) {
    const { data: company } = await supabase
      .from('companies')
      .select('id')
      .eq('owner_id', user.id)
      .maybeSingle();
    if (!company || j?.company_id !== (company as { id: string }).id) notFound();
  }

  // Herramientas del equipo: otras ofertas, empresas y expediente del candidato.
  let otrasOfertas: Array<{ id: string; title: string; company: string | null }> = [];
  let empresas: Array<{ id: string; name: string }> = [];
  let expedienteId: string | null = null;
  if (esEquipo && c?.id) {
    const [{ data: jobs }, { data: comps }, { data: journey }, { data: yaInscrito }] = await Promise.all([
      supabase
        .from('jobs')
        .select('id, title, company:companies(name)')
        .eq('status', 'published')
        .order('created_at', { ascending: false }),
      supabase.from('companies').select('id, name').order('name'),
      supabase.from('candidate_journey').select('id').eq('candidate_id', c.id).maybeSingle(),
      supabase.from('applications').select('job_id').eq('candidate_id', c.id),
    ]);
    const inscritas = new Set((yaInscrito ?? []).map((a) => a.job_id as string));
    otrasOfertas = ((jobs ?? []) as unknown as Array<{ id: string; title: string; company: { name: string } | { name: string }[] | null }>)
      .filter((o) => !inscritas.has(o.id))
      .map((o) => ({ id: o.id, title: o.title, company: pickOne(o.company)?.name ?? null }));
    empresas = (comps ?? []) as Array<{ id: string; name: string }>;
    expedienteId = (journey?.id as string | undefined) ?? null;
  }
  const telefono = p?.phone || c?.phone || null;
  const digitos = (telefono ?? '').replace(/\D/g, '');
  const whatsapp = digitos.length >= 8 ? `https://wa.me/${digitos}` : null;

  // ¿Ya está el candidato en favoritos del empleador?
  let alreadyFavorite = false;
  if (c?.id) {
    const { data: fav } = await supabase
      .from('favorites')
      .select('id')
      .eq('employer_id', user.id)
      .eq('candidate_id', c.id)
      .maybeSingle();
    alreadyFavorite = !!fav;
  }

  const fullName: string = p?.full_name || c?.full_name || c?.headline || c?.current_role || 'Candidato';
  const initials = fullName.split(' ').map((s: string) => s[0]).slice(0, 2).join('').toUpperCase();
  const st = STATUS_LABEL[app.status] ?? STATUS_LABEL.submitted;

  const langs: Array<{ language?: string; level?: string }> = Array.isArray(c?.languages)
    ? (c.languages as Array<{ language?: string; level?: string }>)
    : [];

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <Link
        href="/admin/solicitudes"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> Solicitudes
      </Link>

      {/* Card cabecera */}
      <section className="rounded-2xl border border-border bg-surface p-5">
        <div className="flex items-start gap-4">
          <Avatar className="h-16 w-16 ring-2 ring-background">
            {c?.avatar_url && <AvatarImage src={c.avatar_url} alt="" />}
            <AvatarFallback className="bg-primary-soft text-primary">{initials}</AvatarFallback>
          </Avatar>
          <div className="min-w-0 flex-1">
            <h1 className="truncate font-display text-2xl leading-tight tracking-tight text-foreground">
              {fullName}
            </h1>
            {c?.headline && (
              <p className="mt-0.5 truncate text-sm text-muted-foreground">{c.headline}</p>
            )}
            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
              {c?.location_city && (
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3 w-3" /> {c.location_city}
                  {c.location_country ? `, ${c.location_country}` : ''}
                </span>
              )}
              {c?.years_experience != null && (
                <span className="inline-flex items-center gap-1">
                  <Briefcase className="h-3 w-3" /> {c.years_experience} años de experiencia
                </span>
              )}
            </div>
          </div>
          <Badge variant={st.tone}>{st.label}</Badge>
        </div>

        <p className="mt-4 text-xs text-muted-foreground">
          Solicitud para la oferta{' '}
          {j ? (
            <Link href={`/admin/ofertas/${j.id}`} className="font-medium text-primary hover:underline">
              {j.title}
            </Link>
          ) : (
            <span className="text-foreground">—</span>
          )}
        </p>

        {/* Acciones principales */}
        <div className="mt-5 flex flex-wrap gap-2">
          {c?.profile_id && (
            <StartConversationButton candidateUserId={c.profile_id} candidateName={fullName} />
          )}
          {c?.slug && (
            <Link
              href={`/admin/candidatos/${c.slug}`}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-border bg-surface px-4 text-sm font-medium text-foreground transition-colors hover:bg-muted"
            >
              <ExternalLink className="h-4 w-4" />
              Ver perfil completo
            </Link>
          )}
          {/* Favoritos es del equipo: para la empresa, guardar aquí
              alimentaría una lista que ya no puede abrir. */}
          {esEquipo && c?.id && <FavoriteButton candidateId={c.id} initial={alreadyFavorite} />}
          <ApplicantStatusSelect applicationId={app.id} status={app.status} />
          {esEquipo && whatsapp && (
            <a
              href={whatsapp}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-success/40 bg-surface px-4 text-sm font-medium text-success transition-colors hover:bg-success-soft"
            >
              <MessageCircle className="h-4 w-4" />
              WhatsApp
            </a>
          )}
        </div>

        {/* Acciones del equipo: llevar al candidato a otra oferta mientras no
            esté contratado, o abrir su expediente (conformidad). */}
        {esEquipo && c?.id && (
          <div className="mt-3 flex flex-wrap gap-2 border-t border-border pt-3">
            {expedienteId ? (
              <Link
                href={`/admin/expedientes/${expedienteId}`}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-primary/40 bg-primary-soft px-4 text-sm font-medium text-primary"
              >
                <FolderOpen className="h-4 w-4" />
                Ver expediente
              </Link>
            ) : (
              <>
                <ProponerOfertaButton candidateId={c.id} ofertas={otrasOfertas} />
                <AbrirExpedienteButton
                  candidateId={c.id}
                  empresas={empresas}
                  sugerido={{ position: j?.title ?? null }}
                />
              </>
            )}
          </div>
        )}
      </section>

      {/* Datos de contacto */}
      <section className="rounded-2xl border border-border bg-surface p-5">
        <h2 className="text-sm font-semibold text-foreground">Datos de contacto</h2>
        <ul className="mt-3 space-y-2 text-sm">
          {telefono && (
            <li className="flex items-center gap-2 text-foreground">
              <Phone className="h-4 w-4 text-muted-foreground" /> {telefono}
            </li>
          )}
          {c?.linkedin_url && (
            <li className="flex items-center gap-2">
              <Globe className="h-4 w-4 text-muted-foreground" />
              <a className="text-primary hover:underline" href={c.linkedin_url} target="_blank" rel="noreferrer">
                LinkedIn
              </a>
            </li>
          )}
          {c?.portfolio_url && (
            <li className="flex items-center gap-2">
              <Globe className="h-4 w-4 text-muted-foreground" />
              <a className="text-primary hover:underline" href={c.portfolio_url} target="_blank" rel="noreferrer">
                Portfolio
              </a>
            </li>
          )}
          {c?.cv_url && (
            <li className="flex items-center gap-2">
              <FileText className="h-4 w-4 text-muted-foreground" />
              <a className="text-primary hover:underline" href={c.cv_url} target="_blank" rel="noreferrer">
                Descargar CV
              </a>
            </li>
          )}
          {!telefono && !c?.linkedin_url && !c?.portfolio_url && !c?.cv_url && (
            <li className="text-xs text-muted-foreground">
              El candidato no ha añadido datos de contacto adicionales. Usa el mensaje interno para
              concretar entrevista.
            </li>
          )}
        </ul>
      </section>

      {/* Sobre el candidato */}
      {c?.bio && (
        <section className="rounded-2xl border border-border bg-surface p-5">
          <h2 className="text-sm font-semibold text-foreground">Sobre el candidato</h2>
          <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-foreground">{c.bio}</p>
        </section>
      )}

      {/* Habilidades */}
      {Array.isArray(c?.skills) && c.skills.length > 0 && (
        <section className="rounded-2xl border border-border bg-surface p-5">
          <h2 className="text-sm font-semibold text-foreground">Habilidades</h2>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {c.skills.map((s: string) => (
              <span
                key={s}
                className="inline-flex items-center rounded-full border border-border bg-surface-muted/60 px-2.5 py-0.5 text-xs text-muted-foreground"
              >
                {s}
              </span>
            ))}
          </div>
        </section>
      )}

      {/* Idiomas */}
      {langs.length > 0 && (
        <section className="rounded-2xl border border-border bg-surface p-5">
          <h2 className="text-sm font-semibold text-foreground">Idiomas</h2>
          <ul className="mt-2 space-y-1 text-sm">
            {langs.map((l, i) => (
              <li key={i} className="text-foreground">
                {l.language ?? '—'}{' '}
                <span className="text-muted-foreground">— {l.level ?? ''}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Carta de presentación si la tuviera */}
      {app.cover_letter && (
        <section className="rounded-2xl border border-border bg-surface p-5">
          <h2 className="text-sm font-semibold text-foreground">Mensaje del candidato</h2>
          <p className="mt-2 flex items-start gap-2 whitespace-pre-line text-sm leading-relaxed text-foreground">
            <Mail className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
            {app.cover_letter}
          </p>
        </section>
      )}
    </div>
  );
}
