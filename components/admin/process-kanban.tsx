'use client';

import {
  DndContext,
  type DragEndEvent,
  PointerSensor,
  useDroppable,
  useDraggable,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { useEffect, useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import {
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  GripVertical,
  MapPin,
  Pencil,
  Plus,
  Settings2,
  Trash2,
  X,
} from 'lucide-react';
import {
  asignarOfertaProcesoAction,
  borrarEtapaAction,
  borrarEvaluacionAction,
  crearEtapaAction,
  crearEvaluacionAction,
  moverEtapaAction,
  moverProcesoAction,
  renombrarEtapaAction,
} from '@/app/admin/procesos/actions';
import { ACCEPT_ARCHIVOS, subirArchivoPrivado } from '@/lib/storage/subir-cliente';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { CountryFlag } from '@/components/ui/country-flag';
import { cn } from '@/lib/utils';

type Stage = 'new' | 'contacted' | 'interview' | 'offer' | 'hired' | 'rejected';

export type EtapaTablero = { id: string; name: string; color: string; base_stage: string; propia: boolean };

export type Evaluacion = {
  id: string;
  title: string;
  score: number | null;
  notes: string | null;
  file_name: string | null;
  url: string | null;
  created_at: string;
};

export type ProcesoTablero = {
  id: string;
  etapaId: string;
  candidateSlug: string | null;
  candidateName: string;
  candidateAvatarUrl: string | null;
  candidateHeadline: string | null;
  candidateCountry: string | null;
  candidateLocation: string;
  jobId: string | null;
  jobTitle: string | null;
  companyName: string | null;
  notes: string | null;
  evaluaciones: Evaluacion[];
};

type Oferta = { id: string; title: string; company: string | null };

const COLORES: Record<string, string> = {
  zinc: 'bg-muted',
  blue: 'bg-info-soft',
  violet: 'bg-primary-soft',
  amber: 'bg-warning-soft',
  green: 'bg-success-soft',
  red: 'bg-destructive-soft',
};

const BASE_LABEL: Record<Stage, string> = {
  new: 'Inicio',
  contacted: 'Contacto',
  interview: 'Entrevista / pruebas',
  offer: 'Oferta',
  hired: 'Contratado (cierre)',
  rejected: 'Descartado (cierre)',
};

const campo =
  'w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm focus:border-primary focus:outline-none';

function errorDe(res: unknown): string | null {
  if (res && typeof res === 'object' && 'error' in res) return (res as { error?: string }).error ?? 'Algo ha fallado.';
  return null;
}

export function ProcessKanban({
  items: initial,
  etapas,
  ofertas,
  empresa,
}: {
  items: ProcesoTablero[];
  etapas: EtapaTablero[];
  ofertas: Oferta[];
  empresa: { id: string; name: string } | null;
}) {
  const [items, setItems] = useState(initial);
  const [abierto, setAbierto] = useState<string | null>(null);
  const [editando, setEditando] = useState(false);
  const [, startTransition] = useTransition();
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));

  // Tras guardar algo, el servidor vuelve a mandar los datos: se adoptan.
  useEffect(() => setItems(initial), [initial]);

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over) return;
    const destino = over.id as string;
    const itemId = active.id as string;
    const item = items.find((i) => i.id === itemId);
    if (!item || item.etapaId === destino) return;

    const anterior = item.etapaId;
    setItems((prev) => prev.map((i) => (i.id === itemId ? { ...i, etapaId: destino } : i)));
    startTransition(async () => {
      const err = errorDe(await moverProcesoAction(itemId, destino));
      if (err) {
        alert(err);
        setItems((prev) => prev.map((i) => (i.id === itemId ? { ...i, etapaId: anterior } : i)));
      }
    });
  };

  const procesoAbierto = items.find((i) => i.id === abierto) ?? null;

  return (
    <div className="space-y-3">
      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => setEditando((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs font-medium hover:bg-muted"
        >
          <Settings2 className="h-3.5 w-3.5" /> {editando ? 'Terminar de editar etapas' : 'Editar etapas'}
        </button>
      </div>

      {editando && <NuevaEtapa empresa={empresa} />}

      <DndContext sensors={sensors} onDragEnd={handleDragEnd}>
        <div className="flex gap-3 overflow-x-auto pb-2">
          {etapas.map((col, idx) => {
            const colItems = items.filter((i) => i.etapaId === col.id);
            return (
              <KanbanColumn
                key={col.id}
                etapa={col}
                count={colItems.length}
                editando={editando}
                primera={idx === 0}
                ultima={idx === etapas.length - 1}
                visibles={etapas.map((e) => e.id)}
              >
                {colItems.map((item) => (
                  <KanbanCard key={item.id} item={item} onAbrir={() => setAbierto(item.id)} />
                ))}
                {colItems.length === 0 && (
                  <p className="rounded-md border border-dashed border-border px-3 py-4 text-center text-xs text-muted-foreground">
                    Suelta un candidato aquí
                  </p>
                )}
              </KanbanColumn>
            );
          })}
        </div>
      </DndContext>

      {procesoAbierto && (
        <DetalleProceso proceso={procesoAbierto} ofertas={ofertas} onCerrar={() => setAbierto(null)} />
      )}
    </div>
  );
}

function KanbanColumn({
  etapa,
  count,
  editando,
  primera,
  ultima,
  visibles,
  children,
}: {
  etapa: EtapaTablero;
  count: number;
  editando: boolean;
  primera: boolean;
  ultima: boolean;
  visibles: string[];
  children: React.ReactNode;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: etapa.id });
  const [isPending, startTransition] = useTransition();
  const ejecutar = (fn: () => Promise<unknown>) =>
    startTransition(async () => {
      const err = errorDe(await fn());
      if (err) alert(err);
    });

  return (
    <div
      ref={setNodeRef}
      className={cn(
        'flex w-64 shrink-0 flex-col gap-2 rounded-xl border border-border p-3 transition-colors',
        COLORES[etapa.color] ?? 'bg-muted',
        isOver && 'ring-2 ring-primary',
        isPending && 'opacity-60'
      )}
    >
      <div className="flex items-center justify-between gap-1 px-1">
        <h3 className="truncate text-sm font-semibold text-foreground">
          {etapa.name}
          {etapa.propia && <span className="ml-1 text-[10px] font-normal text-muted-foreground">(de la empresa)</span>}
        </h3>
        <Badge variant="outline" className="bg-surface text-xs">
          {count}
        </Badge>
      </div>
      {editando && (
        <div className="flex items-center gap-1 px-1">
          <button
            type="button"
            disabled={primera}
            onClick={() => ejecutar(() => moverEtapaAction(etapa.id, 'izquierda', visibles))}
            className="rounded p-1 hover:bg-surface disabled:opacity-30"
            aria-label="Mover a la izquierda"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={ultima}
            onClick={() => ejecutar(() => moverEtapaAction(etapa.id, 'derecha', visibles))}
            className="rounded p-1 hover:bg-surface disabled:opacity-30"
            aria-label="Mover a la derecha"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              const nombre = prompt('Nuevo nombre de la etapa', etapa.name);
              if (nombre && nombre !== etapa.name) ejecutar(() => renombrarEtapaAction(etapa.id, nombre));
            }}
            className="rounded p-1 hover:bg-surface"
            aria-label="Renombrar"
          >
            <Pencil className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              if (confirm(`¿Borrar la etapa «${etapa.name}»?`)) ejecutar(() => borrarEtapaAction(etapa.id));
            }}
            className="ml-auto rounded p-1 text-muted-foreground hover:bg-surface hover:text-destructive"
            aria-label="Borrar etapa"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
      <div className="space-y-2">{children}</div>
    </div>
  );
}

function KanbanCard({ item, onAbrir }: { item: ProcesoTablero; onAbrir: () => void }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: item.id });
  const style = transform ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)` } : undefined;
  const initials = item.candidateName
    .split(' ')
    .map((s) => s[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        'group rounded-lg border border-border bg-surface p-3 shadow-sm transition-shadow',
        isDragging && 'rotate-1 opacity-50'
      )}
    >
      <div className="flex items-start gap-2">
        <button
          type="button"
          {...attributes}
          {...listeners}
          className="cursor-grab pt-0.5 text-muted-foreground hover:text-foreground"
          aria-label="Mover"
        >
          <GripVertical className="h-4 w-4" />
        </button>
        <div className="relative">
          <Avatar className="h-8 w-8">
            {item.candidateAvatarUrl && <AvatarImage src={item.candidateAvatarUrl} alt="" />}
            <AvatarFallback className="bg-primary-soft text-xs text-primary">{initials}</AvatarFallback>
          </Avatar>
          {item.candidateCountry && (
            <span className="absolute -bottom-1 -right-1 text-xs">
              <CountryFlag code={item.candidateCountry} size="xs" />
            </span>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <Link
            href={item.candidateSlug ? `/admin/candidatos/${item.candidateSlug}` : '#'}
            className="block truncate text-sm font-medium text-foreground hover:text-primary hover:underline"
          >
            {item.candidateName}
          </Link>
          {(item.jobTitle || item.companyName) && (
            <p className="truncate text-xs text-muted-foreground">
              {[item.jobTitle, item.companyName].filter(Boolean).join(' · ')}
            </p>
          )}
          {item.candidateLocation && (
            <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-muted-foreground">
              <MapPin className="h-3 w-3" /> {item.candidateLocation}
            </p>
          )}
        </div>
      </div>
      {item.notes && <p className="mt-2 line-clamp-2 text-xs text-muted-foreground">{item.notes}</p>}
      <button
        type="button"
        onClick={onAbrir}
        className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
      >
        <ClipboardCheck className="h-3.5 w-3.5" />
        {item.evaluaciones.length > 0
          ? `${item.evaluaciones.length} evaluaci${item.evaluaciones.length === 1 ? 'ón' : 'ones'}`
          : 'Evaluaciones'}
      </button>
    </div>
  );
}

function NuevaEtapa({ empresa }: { empresa: { id: string; name: string } | null }) {
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const form = useRef<HTMLFormElement>(null);
  return (
    <form
      ref={form}
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        setError(null);
        startTransition(async () => {
          const err = errorDe(
            await crearEtapaAction({
              name: String(fd.get('name') ?? ''),
              color: String(fd.get('color') ?? 'zinc'),
              base_stage: String(fd.get('base_stage') ?? 'interview') as Stage,
              company_id: fd.get('ambito') === 'empresa' && empresa ? empresa.id : null,
            })
          );
          if (err) setError(err);
          else form.current?.reset();
        });
      }}
      className="flex flex-wrap items-end gap-2 rounded-xl border border-primary/30 bg-surface p-3"
    >
      <label className="text-xs font-medium text-muted-foreground">
        Nueva etapa
        <input name="name" required placeholder="Prueba técnica" className={cn(campo, 'mt-1 w-48')} />
      </label>
      <label className="text-xs font-medium text-muted-foreground">
        Equivale a
        <select name="base_stage" defaultValue="interview" className={cn(campo, 'mt-1 w-44')}>
          {(Object.keys(BASE_LABEL) as Stage[]).map((k) => (
            <option key={k} value={k}>
              {BASE_LABEL[k]}
            </option>
          ))}
        </select>
      </label>
      <label className="text-xs font-medium text-muted-foreground">
        Color
        <select name="color" defaultValue="violet" className={cn(campo, 'mt-1 w-28')}>
          <option value="zinc">Gris</option>
          <option value="blue">Azul</option>
          <option value="violet">Violeta</option>
          <option value="amber">Ámbar</option>
          <option value="green">Verde</option>
          <option value="red">Rojo</option>
        </select>
      </label>
      <label className="text-xs font-medium text-muted-foreground">
        Para
        <select name="ambito" defaultValue={empresa ? 'empresa' : 'todas'} className={cn(campo, 'mt-1 w-48')}>
          <option value="todas">Todas las empresas</option>
          {empresa && <option value="empresa">Solo {empresa.name}</option>}
        </select>
      </label>
      <button
        type="submit"
        disabled={isPending}
        className="inline-flex h-9 items-center gap-1 rounded-lg bg-primary px-3 text-sm font-medium text-primary-foreground disabled:opacity-50"
      >
        <Plus className="h-4 w-4" /> Añadir
      </button>
      {!empresa && (
        <p className="w-full text-[11px] text-muted-foreground">
          Para crear una etapa solo de una empresa, filtra antes por esa empresa.
        </p>
      )}
      {error && <p className="w-full text-xs text-destructive">{error}</p>}
    </form>
  );
}

function DetalleProceso({
  proceso,
  ofertas,
  onCerrar,
}: {
  proceso: ProcesoTablero;
  ofertas: Oferta[];
  onCerrar: () => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const archivo = useRef<HTMLInputElement>(null);
  const form = useRef<HTMLFormElement>(null);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4" onClick={onCerrar}>
      <div
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-background p-5 sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="truncate text-lg font-semibold">{proceso.candidateName}</h2>
            <p className="text-xs text-muted-foreground">{proceso.candidateHeadline ?? ''}</p>
          </div>
          <button type="button" onClick={onCerrar} aria-label="Cerrar">
            <X className="h-5 w-5" />
          </button>
        </div>

        <label className="mt-4 block text-xs font-medium text-muted-foreground">
          Oferta (y empresa) del proceso
          <select
            defaultValue={proceso.jobId ?? ''}
            disabled={isPending}
            onChange={(e) =>
              startTransition(async () => {
                const err = errorDe(await asignarOfertaProcesoAction(proceso.id, e.target.value || null));
                if (err) setError(err);
              })
            }
            className={cn(campo, 'mt-1')}
          >
            <option value="">— Sin oferta —</option>
            {ofertas.map((o) => (
              <option key={o.id} value={o.id}>
                {o.title}
                {o.company ? ` · ${o.company}` : ''}
              </option>
            ))}
          </select>
        </label>

        <h3 className="mt-5 text-sm font-semibold">Evaluaciones</h3>
        {proceso.evaluaciones.length === 0 ? (
          <p className="mt-1 text-xs text-muted-foreground">Todavía no hay ninguna.</p>
        ) : (
          <ul className="mt-2 space-y-2">
            {proceso.evaluaciones.map((e) => (
              <li key={e.id} className="rounded-lg border border-border p-3 text-sm">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-medium">
                      {e.title}
                      {e.score != null && <span className="ml-2 text-primary">{e.score}</span>}
                    </p>
                    {e.notes && <p className="mt-0.5 whitespace-pre-line text-xs text-muted-foreground">{e.notes}</p>}
                    {e.url && (
                      <a href={e.url} target="_blank" rel="noopener noreferrer" className="text-xs text-primary hover:underline">
                        {e.file_name ?? 'Archivo'}
                      </a>
                    )}
                    <p className="text-[11px] text-muted-foreground">{new Date(e.created_at).toLocaleDateString('es-ES')}</p>
                  </div>
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => {
                      if (!confirm('¿Borrar esta evaluación?')) return;
                      startTransition(async () => {
                        const err = errorDe(await borrarEvaluacionAction(e.id));
                        if (err) setError(err);
                      });
                    }}
                    className="text-muted-foreground hover:text-destructive"
                    aria-label="Borrar evaluación"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}

        <form
          ref={form}
          onSubmit={(ev) => {
            ev.preventDefault();
            const fd = new FormData(ev.currentTarget);
            setError(null);
            startTransition(async () => {
              let file: { path: string; name: string } | null = null;
              const f = archivo.current?.files?.[0];
              if (f) {
                const subido = await subirArchivoPrivado('expedientes', `procesos/${proceso.id}`, f);
                if ('error' in subido) {
                  setError(subido.error);
                  return;
                }
                file = { path: subido.path, name: subido.name };
              }
              const nota = String(fd.get('score') ?? '').replace(',', '.');
              const err = errorDe(
                await crearEvaluacionAction({
                  process_id: proceso.id,
                  title: String(fd.get('title') ?? ''),
                  score: nota ? Number(nota) : null,
                  notes: String(fd.get('notes') ?? ''),
                  file_path: file?.path ?? null,
                  file_name: file?.name ?? null,
                })
              );
              if (err) setError(err);
              else form.current?.reset();
            });
          }}
          className="mt-4 grid gap-2 rounded-xl border border-border p-3 sm:grid-cols-[1fr_90px]"
        >
          <input name="title" required placeholder="Entrevista, prueba técnica, test…" className={campo} />
          <input name="score" inputMode="decimal" placeholder="Nota" className={campo} />
          <textarea name="notes" rows={2} placeholder="Comentarios" className={cn(campo, 'sm:col-span-2')} />
          <input ref={archivo} type="file" accept={ACCEPT_ARCHIVOS} className={cn(campo, 'sm:col-span-2')} />
          {error && <p className="text-xs text-destructive sm:col-span-2">{error}</p>}
          <button
            type="submit"
            disabled={isPending}
            className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50 sm:col-span-2"
          >
            {isPending ? 'Guardando…' : 'Añadir evaluación'}
          </button>
        </form>
      </div>
    </div>
  );
}
