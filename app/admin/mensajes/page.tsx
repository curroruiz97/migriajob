import Link from 'next/link';
import { ChevronRight, MessageSquare } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { formatDistanceToNow } from 'date-fns';
import { es } from 'date-fns/locale';
import { esDelEquipo } from '@/lib/auth/solo-equipo';

export const metadata = { title: 'Mensajes' };

type Grupo = 'proceso' | 'consultas' | 'empresas';

/**
 * Para el equipo, los mensajes se reparten en tres bandejas (punto 4 de los
 * ajustes de Talnet):
 * - En proceso: candidatos con expediente o proceso de selección abierto.
 * - Preguntan por ofertas: el resto de candidatos que escriben.
 * - Empresas: las consultas de empresas que piden servicios (formulario de
 *   contacto); su detalle y respuesta están en Consultas.
 * La empresa cliente ve su bandeja de siempre, sin pestañas.
 */
export default async function MensajesPage({
  searchParams,
}: {
  searchParams: Promise<{ grupo?: string }>;
}) {
  const { grupo: grupoParam } = await searchParams;
  const esEquipo = await esDelEquipo();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;

  type Participant = { id: string; full_name: string | null; avatar_url: string | null } | null;
  type ConversationRow = {
    id: string;
    last_message_at: string;
    employer_id: string;
    candidate_id: string;
    employer: Participant;
    candidate: Participant;
    messages: Array<{ id: string; body: string; sender_id: string; created_at: string; read_at: string | null }>;
  };

  // Trae conversaciones + interlocutor + último mensaje
  const { data } = await supabase
    .from('conversations')
    .select(`
      id, last_message_at, employer_id, candidate_id,
      employer:profiles!conversations_employer_id_fkey(id, full_name, avatar_url),
      candidate:profiles!conversations_candidate_id_fkey(id, full_name, avatar_url),
      messages (id, body, sender_id, created_at, read_at)
    `)
    .or(`employer_id.eq.${user.id},candidate_id.eq.${user.id}`)
    .order('last_message_at', { ascending: false });

  const conversations = (data ?? []) as unknown as ConversationRow[];

  // En proceso: perfiles de candidato con expediente en curso o proceso de selección.
  const enProceso = new Set<string>();
  let empresasPendientes: Array<{ id: string; name: string; company: string | null; message: string; created_at: string }> = [];
  if (esEquipo) {
    const ids = conversations.map((c) => c.candidate_id);
    if (ids.length > 0) {
      const { data: cands } = await supabase.from('candidates').select('id, profile_id').in('profile_id', ids);
      const porCandidato = new Map((cands ?? []).map((c) => [c.id, c.profile_id as string]));
      const candIds = Array.from(porCandidato.keys());
      if (candIds.length > 0) {
        const [{ data: jj }, { data: pp }] = await Promise.all([
          supabase.from('candidate_journey').select('candidate_id').in('candidate_id', candIds).eq('outcome', 'en_curso'),
          supabase.from('selection_processes').select('candidate_id').in('candidate_id', candIds),
        ]);
        for (const r of [...(jj ?? []), ...(pp ?? [])]) {
          const perfil = porCandidato.get(r.candidate_id);
          if (perfil) enProceso.add(perfil);
        }
      }
    }
    const { data: emp } = await supabase
      .from('contact_requests')
      .select('id, name, company, message, created_at')
      .eq('role', 'company')
      .eq('handled', false)
      .eq('is_spam', false)
      .order('created_at', { ascending: false })
      .limit(100);
    empresasPendientes = emp ?? [];
  }
  const grupo: Grupo = grupoParam === 'consultas' || grupoParam === 'empresas' ? grupoParam : 'proceso';

  const todos = conversations.map((c) => {
    const isEmployer = c.employer_id === user.id;
    const other = isEmployer ? c.candidate : c.employer;
    const messages = (c.messages ?? []).sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );
    const lastMsg = messages[0];
    const unread = messages.filter((m) => m.sender_id !== user.id && !m.read_at).length;
    return { id: c.id, other, lastMsg, lastMessageAt: c.last_message_at, unread, enProceso: enProceso.has(c.candidate_id) };
  });
  const items = !esEquipo
    ? todos
    : todos.filter((c) => (grupo === 'proceso' ? c.enProceso : grupo === 'consultas' ? !c.enProceso : false));
  const cuenta = {
    proceso: todos.filter((c) => c.enProceso).length,
    consultas: todos.filter((c) => !c.enProceso).length,
    empresas: empresasPendientes.length,
  };

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Mensajes</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {items.length === 0
              ? 'Todavía no tienes conversaciones.'
              : `${items.length} ${items.length === 1 ? 'conversación' : 'conversaciones'}`}
          </p>
        </div>
        {/* Arrancar una conversación se hace desde el catálogo, que ya no es
            de la empresa. Ella responde a quien le escribe y escribe a quien se
            inscribe en sus ofertas, desde la candidatura. */}
        {esEquipo && (
          <Button asChild variant="outline" size="sm">
            <Link href="/admin/candidatos">+ Iniciar conversación</Link>
          </Button>
        )}
      </div>

      {esEquipo && (
        <div className="flex flex-wrap gap-2">
          {(
            [
              ['proceso', 'Candidatos en proceso'],
              ['consultas', 'Candidatos que preguntan'],
              ['empresas', 'Empresas que piden servicios'],
            ] as const
          ).map(([k, l]) => (
            <Link
              key={k}
              href={`/admin/mensajes?grupo=${k}`}
              className={`rounded-full px-3 py-1.5 text-xs font-medium ${
                grupo === k ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground hover:bg-muted/70'
              }`}
            >
              {l} ({cuenta[k]})
            </Link>
          ))}
        </div>
      )}

      {esEquipo && grupo === 'empresas' ? (
        empresasPendientes.length === 0 ? (
          <EmptyState
            icon={MessageSquare}
            title="Ninguna empresa pendiente"
            description="Las consultas de empresas por el formulario de contacto aparecen aquí hasta que se marcan como atendidas."
          />
        ) : (
          <ul className="divide-y divide-border rounded-xl border border-border bg-surface">
            {empresasPendientes.map((e) => (
              <li key={e.id}>
                <Link href={`/admin/consultas/${e.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-muted/50">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-sm font-bold text-foreground">
                        {e.company ? `${e.company} · ${e.name}` : e.name}
                      </p>
                      <span className="shrink-0 text-xs text-muted-foreground">
                        {formatDistanceToNow(new Date(e.created_at), { locale: es, addSuffix: true })}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-xs text-muted-foreground">{e.message}</p>
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                </Link>
              </li>
            ))}
          </ul>
        )
      ) : items.length === 0 ? (
        <EmptyState
          icon={MessageSquare}
          title="No tienes conversaciones todavía"
          description="Explora perfiles y contacta directamente. Las conversaciones aparecerán aquí."
        />
      ) : (
        <ul className="divide-y divide-border rounded-xl border border-border bg-surface">
          {items.map((c) => {
            const otherName = (c.other as { full_name?: string | null })?.full_name ?? 'Usuario';
            const otherAvatar = (c.other as { avatar_url?: string | null })?.avatar_url ?? null;
            const initials = otherName.split(' ').map((s) => s[0]).slice(0, 2).join('').toUpperCase();

            return (
              <li key={c.id}>
                <Link
                  href={`/admin/mensajes/${c.id}`}
                  className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/50"
                >
                  <Avatar className="h-11 w-11">
                    {otherAvatar && <AvatarImage src={otherAvatar} alt="" />}
                    <AvatarFallback className="bg-primary-soft text-primary">{initials}</AvatarFallback>
                  </Avatar>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className={`truncate text-sm ${c.unread > 0 ? 'font-bold text-foreground' : 'font-medium text-foreground'}`}>
                        {otherName}
                      </p>
                      <span className="shrink-0 text-xs text-muted-foreground">
                        {formatDistanceToNow(new Date(c.lastMessageAt), { locale: es, addSuffix: true })}
                      </span>
                    </div>
                    <p className={`mt-0.5 truncate text-xs ${c.unread > 0 ? 'text-foreground' : 'text-muted-foreground'}`}>
                      {c.lastMsg?.body ?? 'Conversación abierta'}
                    </p>
                  </div>
                  {c.unread > 0 && (
                    <span className="shrink-0 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-[10px] font-bold text-primary-foreground">
                      {c.unread}
                    </span>
                  )}
                  <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
