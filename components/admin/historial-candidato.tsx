import Link from 'next/link';
import { Briefcase, FolderOpen, History, StickyNote, Workflow } from 'lucide-react';
import type { EventoHistorial } from '@/lib/db/historial-candidato';

const ICONO = {
  candidatura: Briefcase,
  proceso: Workflow,
  expediente: FolderOpen,
  nota: StickyNote,
} as const;

export function HistorialCandidato({ eventos }: { eventos: EventoHistorial[] }) {
  return (
    <section className="rounded-2xl border border-border bg-surface p-5">
      <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-foreground">
        <History className="h-4 w-4 text-primary" /> Historial
      </h2>
      {eventos.length === 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">Sin actividad todavía.</p>
      ) : (
        <ol className="mt-4 space-y-3 border-l border-border pl-4">
          {eventos.map((e, i) => {
            const Icono = ICONO[e.tipo];
            const contenido = (
              <>
                <p className="text-sm font-medium text-foreground">{e.texto}</p>
                {e.detalle && <p className="whitespace-pre-line text-xs text-muted-foreground">{e.detalle}</p>}
                <p className="text-[11px] text-muted-foreground">{new Date(e.fecha).toLocaleString('es-ES')}</p>
              </>
            );
            return (
              <li key={i} className="relative">
                <span className="absolute -left-[25px] top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-surface">
                  <Icono className="h-3.5 w-3.5 text-primary" />
                </span>
                {e.href ? (
                  <Link href={e.href} className="block rounded-lg hover:bg-muted/40">
                    {contenido}
                  </Link>
                ) : (
                  contenido
                )}
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
