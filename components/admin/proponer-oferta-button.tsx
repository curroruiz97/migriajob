'use client';

import { useState, useTransition } from 'react';
import { Send, X } from 'lucide-react';
import { proponerOtraOfertaAction } from '@/app/admin/solicitudes/actions';

type Oferta = { id: string; title: string; company: string | null };

/**
 * «Proponer para otra oferta»: el equipo lleva a un candidato a otro
 * requerimiento mientras no se confirme su contratación en ninguno.
 */
export function ProponerOfertaButton({
  candidateId,
  ofertas,
  className,
}: {
  candidateId: string;
  ofertas: Oferta[];
  className?: string;
}) {
  const [abierto, setAbierto] = useState(false);
  const [jobId, setJobId] = useState('');
  const [mensaje, setMensaje] = useState<{ ok: boolean; texto: string } | null>(null);
  const [isPending, startTransition] = useTransition();

  function proponer() {
    if (!jobId) return;
    setMensaje(null);
    startTransition(async () => {
      const res = await proponerOtraOfertaAction(candidateId, jobId);
      if (res && 'error' in res) setMensaje({ ok: false, texto: res.error ?? 'Algo ha fallado.' });
      else {
        setMensaje({ ok: true, texto: 'Propuesto. La candidatura aparece ya en esa oferta.' });
        setJobId('');
      }
    });
  }

  if (!abierto) {
    return (
      <button
        type="button"
        onClick={() => setAbierto(true)}
        className={
          className ??
          'inline-flex h-10 items-center gap-1.5 rounded-xl border border-border bg-surface px-4 text-sm font-medium text-foreground transition-colors hover:bg-muted'
        }
      >
        <Send className="h-4 w-4" />
        Proponer para otra oferta
      </button>
    );
  }

  return (
    <div className="w-full space-y-2 rounded-xl border border-primary/30 bg-primary-soft/20 p-3">
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium text-foreground">Proponer para otra oferta</span>
        <button type="button" onClick={() => setAbierto(false)} aria-label="Cerrar">
          <X className="h-4 w-4" />
        </button>
      </div>
      {ofertas.length === 0 ? (
        <p className="text-xs text-muted-foreground">No hay otras ofertas publicadas.</p>
      ) : (
        <div className="flex flex-col gap-2 sm:flex-row">
          <select
            value={jobId}
            onChange={(e) => setJobId(e.target.value)}
            className="flex-1 rounded-lg border border-border bg-surface px-3 py-2 text-sm"
          >
            <option value="">Elige la oferta…</option>
            {ofertas.map((o) => (
              <option key={o.id} value={o.id}>
                {o.title}
                {o.company ? ` · ${o.company}` : ''}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={proponer}
            disabled={!jobId || isPending}
            className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
          >
            {isPending ? 'Proponiendo…' : 'Proponer'}
          </button>
        </div>
      )}
      {mensaje && (
        <p className={mensaje.ok ? 'text-xs text-success' : 'text-xs text-destructive'}>{mensaje.texto}</p>
      )}
    </div>
  );
}
