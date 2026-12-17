import Link from 'next/link';
import {
  ArrowRight,
  Briefcase,
  Building2,
  Clock,
  Cpu,
  Crown,
  Eye,
  HardHat,
  HeartHandshake,
  Lock,
  Target,
  Users,
  UsersRound,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ContactoForm } from '../contacto/contacto-form';

export const metadata = {
  title: 'Talnet España · Perú — Reclutamiento y selección',
  description:
    'Consultora internacional de reclutamiento y selección, con más de 35 años de experiencia en España y Perú. Procesos de selección rápidos, eficientes y adaptados a cada empresa.',
};

/**
 * Web del mercado nacional (ajustes de Talnet, punto 1): reclutamiento en
 * España y en Perú, con entrada para empresas y para candidatos de cada país.
 * Textos de la maqueta que preparó Talnet. Las consultas que llegan desde
 * aquí se guardan con su mercado para separarlas en el panel.
 */

const MERCADOS = [
  {
    codigo: 'es' as const,
    nombre: 'España',
    lema: 'Donde nació Talnet: reclutamiento para el mercado español.',
  },
  {
    codigo: 'pe' as const,
    nombre: 'Perú',
    lema: 'Nuestro estándar español, llevado al mercado peruano.',
  },
];

const PASOS = [
  { titulo: 'Te escuchamos', texto: 'Conocemos tu empresa, tu equipo o tu trayectoria antes de actuar.' },
  { titulo: 'Buscamos', texto: 'Evaluamos perfiles u oportunidades alineados con lo que necesitas.' },
  { titulo: 'Conectamos', texto: 'Presentamos candidatos o vacantes con criterio y sin ruido.' },
  { titulo: 'Acompañamos', texto: 'Seguimos a tu lado también después de la contratación.' },
];

const PUESTOS = [
  { icon: Cpu, area: 'Tecnología', titulo: 'Perfiles IT y digitales', texto: 'Desarrolladores, analistas y líderes de producto para equipos en crecimiento.' },
  { icon: Briefcase, area: 'Comercial', titulo: 'Ventas y operaciones', texto: 'Equipos comerciales y de gestión para retail, servicios e industria.' },
  { icon: Crown, area: 'Dirección', titulo: 'Gerencia y mandos medios', texto: 'Búsqueda confidencial de perfiles directivos con visión estratégica.' },
  { icon: HardHat, area: 'Industria', titulo: 'Minería subterránea', texto: 'Reclutamiento especializado de personal para operaciones de minería subterránea.' },
  { icon: UsersRound, area: 'Volumen', titulo: 'Reclutamiento masivo', texto: 'Procesos ágiles para cubrir grandes volúmenes de vacantes en poco tiempo.' },
];

const COMPROMISO = [
  { icon: HeartHandshake, titulo: 'Trato humano', texto: 'Un asesor con nombre y apellido que te conoce.' },
  { icon: Lock, titulo: 'Confidencialidad', texto: 'Tus datos y los de tu empresa, siempre protegidos.' },
  { icon: Eye, titulo: 'Transparencia', texto: 'Información clara en cada etapa del proceso.' },
  { icon: Clock, titulo: 'Respuesta ágil', texto: 'Te contestamos en menos de 24 horas.' },
];

export default async function EspanaPeruPage({
  searchParams,
}: {
  searchParams: Promise<{ mercado?: string; perfil?: string }>;
}) {
  const { mercado, perfil } = await searchParams;
  const mercadoForm = mercado === 'pe' ? 'pe' : mercado === 'es' ? 'es' : undefined;
  const rolForm = perfil === 'candidato' ? 'candidate' : perfil === 'empresa' ? 'company' : undefined;

  return (
    <div className="bg-background">
      {/* HERO */}
      <section className="relative overflow-hidden bg-hero-gradient">
        <div className="bg-patron-marca absolute inset-0 opacity-50" aria-hidden="true" />
        <div className="relative mx-auto max-w-4xl px-4 py-20 text-center sm:px-6 lg:px-8">
          <Badge variant="soft" className="mb-4">
            Empresa internacional de origen español · +35 años
          </Badge>
          <h1 className="font-display text-4xl tracking-tight text-foreground sm:text-6xl">
            Conectamos empresas con el <em className="text-gradient-primary not-italic">mejor talento</em> que
            necesitan.
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-lg text-muted-foreground">
            Somos una consultora internacional de reclutamiento y selección, con más de 35 años de experiencia en
            España y Perú. Ofrecemos procesos de selección rápidos, eficientes y adaptados a las necesidades de cada
            organización.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Button asChild size="lg">
              <a href="#contacto">
                Habla con un asesor <ArrowRight className="ml-1.5 h-4 w-4" />
              </a>
            </Button>
          </div>
          <p className="mt-3 text-xs text-muted-foreground">Respuesta en menos de 24 horas</p>
          <div className="mt-6 flex flex-wrap justify-center gap-x-6 gap-y-1 text-sm text-muted-foreground">
            <span>Origen español</span>
            <span>Presencia internacional</span>
            <span>Trato personalizado</span>
          </div>
        </div>
      </section>

      {/* ESPAÑA · PERÚ: entradas */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <h2 className="text-center font-display text-3xl text-foreground sm:text-4xl">España · Perú · Una sola red</h2>
        <div className="mt-10 grid gap-6 lg:grid-cols-2">
          {MERCADOS.map((m) => (
            <div key={m.codigo} className="rounded-2xl border border-border bg-surface p-6">
              <h3 className="font-display text-2xl text-foreground">{m.nombre}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{m.lema}</p>
              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <Link
                  href={`/espana-peru?mercado=${m.codigo}&perfil=empresa#contacto`}
                  className="card-hover block rounded-xl border border-border p-4"
                >
                  <Building2 className="h-6 w-6 text-primary" />
                  <p className="mt-3 text-[11px] uppercase tracking-wider text-muted-foreground">Empresas · {m.nombre}</p>
                  <p className="mt-0.5 font-semibold text-foreground">Soy cliente</p>
                  <p className="mt-1 text-sm text-muted-foreground">Publica vacantes y solicita perfiles.</p>
                  <span className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-primary">
                    Acceder <ArrowRight className="h-3.5 w-3.5" />
                  </span>
                </Link>
                <Link
                  href={`/espana-peru?mercado=${m.codigo}&perfil=candidato#contacto`}
                  className="card-hover block rounded-xl border border-border p-4"
                >
                  <Users className="h-6 w-6 text-primary" />
                  <p className="mt-3 text-[11px] uppercase tracking-wider text-muted-foreground">Talento · {m.nombre}</p>
                  <p className="mt-0.5 font-semibold text-foreground">Soy candidato</p>
                  <p className="mt-1 text-sm text-muted-foreground">Explora ofertas y envía tu CV.</p>
                  <span className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-primary">
                    Acceder <ArrowRight className="h-3.5 w-3.5" />
                  </span>
                </Link>
              </div>
            </div>
          ))}
        </div>
        <p className="mt-6 text-center text-sm text-muted-foreground">
          ¿Buscas empleo ya? Mira las{' '}
          <Link href="/empleos" className="font-medium text-primary hover:underline">
            ofertas abiertas
          </Link>{' '}
          o{' '}
          <Link href="/registro?role=candidate" className="font-medium text-primary hover:underline">
            crea tu cuenta
          </Link>{' '}
          y sube tu CV.
        </p>
      </section>

      {/* QUIÉNES SOMOS */}
      <section className="border-y border-border bg-surface-muted/40 py-16">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
          <Badge variant="outline">Quiénes somos</Badge>
          <h2 className="mt-3 font-display text-3xl text-foreground sm:text-4xl">Origen español, vocación internacional</h2>
          <p className="mt-4 max-w-3xl text-muted-foreground">
            Talnet nació en España y suma más de 35 años de experiencia uniendo a las empresas que abren vacantes con el
            mejor talento humano. Hoy lleva ese mismo estándar de calidad a Perú.
          </p>
          <div className="mt-8 grid gap-6 md:grid-cols-2">
            <div className="rounded-2xl border border-border bg-surface p-6">
              <Target className="h-6 w-6 text-primary" />
              <h3 className="mt-3 text-lg font-semibold text-foreground">Misión</h3>
              <p className="mt-1 text-sm text-muted-foreground">
                Fomentar las ofertas laborales y unir a las empresas que abren vacantes con el mejor talento humano, a
                través de procesos de selección rigurosos, transparentes y cercanos.
              </p>
            </div>
            <div className="rounded-2xl border border-border bg-surface p-6">
              <Eye className="h-6 w-6 text-primary" />
              <h3 className="mt-3 text-lg font-semibold text-foreground">Visión</h3>
              <p className="mt-1 text-sm text-muted-foreground">
                Ser el aliado internacional de referencia para empresas y profesionales, llevando más de 35 años de
                experiencia española a cada mercado donde estamos presentes.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* CÓMO TRABAJAMOS */}
      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:px-8">
        <h2 className="font-display text-3xl text-foreground sm:text-4xl">Un proceso claro, de persona a persona</h2>
        <p className="mt-2 text-muted-foreground">Sabrás en qué punto estamos en cada etapa, sin sorpresas.</p>
        <ol className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {PASOS.map((p, i) => (
            <li key={p.titulo} className="rounded-2xl border border-border bg-surface p-5">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary text-sm font-bold text-primary-foreground">
                {i + 1}
              </span>
              <h3 className="mt-3 font-semibold text-foreground">{p.titulo}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{p.texto}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* EXPERIENCIA */}
      <section className="bg-[#100E51] py-16 text-white">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <h2 className="font-display text-3xl sm:text-4xl">Más de 35 años de experiencia, con origen en España</h2>
          <p className="mt-2 text-white/70">
            Una trayectoria que empezó en España y hoy conecta empresas y talento en más de un país.
          </p>
          <dl className="mt-10 grid grid-cols-2 gap-6 lg:grid-cols-4">
            {[
              ['+35', 'años de experiencia'],
              ['2', 'países: España y Perú'],
              ['2', 'perfiles: empresa y candidato'],
              ['1', 'misión: unir empresas y talento'],
            ].map(([n, t]) => (
              <div key={t}>
                <dt className="font-display text-5xl">{n}</dt>
                <dd className="mt-1 text-sm text-white/70">{t}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* PUESTOS */}
      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:px-8">
        <h2 className="font-display text-3xl text-foreground sm:text-4xl">Puestos que reclutamos</h2>
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {PUESTOS.map((p) => (
            <div key={p.titulo} className="rounded-2xl border border-border bg-surface p-5">
              <p.icon className="h-6 w-6 text-primary" />
              <p className="mt-3 text-[11px] uppercase tracking-wider text-muted-foreground">{p.area}</p>
              <h3 className="font-semibold text-foreground">{p.titulo}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{p.texto}</p>
            </div>
          ))}
        </div>
      </section>

      {/* COMPROMISO */}
      <section className="border-t border-border bg-surface-muted/40 py-16">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <h2 className="font-display text-3xl text-foreground sm:text-4xl">Lo que puedes esperar de nosotros</h2>
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {COMPROMISO.map((c) => (
              <div key={c.titulo} className="rounded-2xl border border-border bg-surface p-5">
                <c.icon className="h-6 w-6 text-primary" />
                <h3 className="mt-3 font-semibold text-foreground">{c.titulo}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{c.texto}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CONTACTO */}
      <section id="contacto" className="py-16">
        <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
          <div className="text-center">
            <h2 className="font-display text-3xl text-foreground sm:text-4xl">¿Hablamos? Estamos para ayudarte</h2>
            <p className="mt-2 text-muted-foreground">
              Cuéntanos qué buscas, sin compromiso. Te respondemos en menos de 24 horas.
            </p>
            <div className="mt-4 flex justify-center gap-2">
              {MERCADOS.map((m) => (
                <Link
                  key={m.codigo}
                  href={`/espana-peru?mercado=${m.codigo}${perfil ? `&perfil=${perfil}` : ''}#contacto`}
                  className={
                    mercadoForm === m.codigo
                      ? 'rounded-full bg-primary px-3 py-1 text-xs font-medium text-primary-foreground'
                      : 'rounded-full bg-muted px-3 py-1 text-xs font-medium text-muted-foreground hover:bg-muted/70'
                  }
                >
                  {m.nombre}
                </Link>
              ))}
            </div>
          </div>
          <ContactoForm
            key={`${mercadoForm ?? ''}-${rolForm ?? ''}`}
            mercado={mercadoForm}
            rol={rolForm}
            origen="/espana-peru"
          />
        </div>
      </section>
    </div>
  );
}
