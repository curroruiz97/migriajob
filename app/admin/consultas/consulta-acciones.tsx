'use client';

import { useState, useTransition } from 'react';
import { CheckCircle2, Loader2, RotateCcw, ShieldX } from 'lucide-react';
import { actualizarConsultaAction } from './actions';

export function ConsultaAcciones({
  id,
  handled,
  isSpam,
  notes,
}: {
  id: string;
  handled: boolean;
  isSpam: boolean;
  notes: string | null;
}) {
  const [nota, setNota] = useState(notes ?? '');
  const [error, setError] = useState<string | null>(null);
  const [guardado, setGuardado] = useState(false);
  const [isPending, startTransition] = useTransition();

  function cambiar(c: Parameters<typeof actualizarConsultaAction>[1]) {
    setError(null);
    setGuardado(false);
    startTransition(async () => {
      const res = await actualizarConsultaAction(id, c);
      if (res && 'error' in res) setError(res.error ?? 'Algo ha fallado.');
      else if (c.notes !== undefined) setGuardado(true);
    });
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={isPending}
          onClick={() => cambiar({ handled: !handled })}
          className={
            handled
              ? 'inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-2 text-sm font-medium hover:bg-muted'
              : 'inline-flex items-center gap-1.5 rounded-lg bg-success px-3 py-2 text-sm font-medium text-white hover:bg-success/90'
          }
        >
          {handled ? <RotateCcw className="h-4 w-4" /> : <CheckCircle2 className="h-4 w-4" />}
          {handled ? 'Volver a pendiente' : 'Marcar como atendida'}
        </button>
        <button
          type="button"
          disabled={isPending}
          onClick={() => cambiar({ is_spam: !isSpam })}
          className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-muted"
        >
          <ShieldX className="h-4 w-4" /> {isSpam ? 'No es spam' : 'Es spam'}
        </button>
        {isPending && <Loader2 className="h-4 w-4 animate-spin self-center text-muted-foreground" />}
      </div>

      <div>
        <label htmlFor="nota" className="text-xs font-medium text-muted-foreground">
          Nota interna (solo la ve el equipo)
        </label>
        <textarea
          id="nota"
          rows={4}
          value={nota}
          onChange={(e) => setNota(e.target.value)}
          placeholder="Qué se le ha respondido, a quién se ha pasado, próximos pasos…"
          className="mt-1 w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm focus:border-primary focus:outline-none"
        />
        <div className="mt-2 flex items-center gap-3">
          <button
            type="button"
            disabled={isPending || nota === (notes ?? '')}
            onClick={() => cambiar({ notes: nota })}
            className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
          >
            Guardar nota
          </button>
          {guardado && <span className="text-xs text-success">Guardada</span>}
        </div>
      </div>
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}
