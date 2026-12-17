import { describe, expect, test } from 'bun:test';
import { slugify, generateJobSlug } from '@/lib/utils/slugify';
import { JOURNEY_STAGES, getStageIndex, getStageProgress } from '@/lib/journey-stages';
import { signUpSchema, signInSchema } from '@/lib/validations/auth';
import { rutaParaAnalitica } from '@/components/public/analytics';
import { normalizarEstado } from '@/lib/ofertas/estados';

/**
 * Pruebas de la lógica que no depende de la base de datos ni del navegador.
 *
 * Se ejecutan con `bun test`, sin dependencias añadidas y sin credenciales, y
 * corren en cada cambio dentro del CI. No cubren los flujos de producto —eso
 * necesita una base de datos de pruebas, que no existe todavía— pero sí lo que
 * más silenciosamente puede romperse: generación de direcciones, etapas del
 * proceso migratorio y validación de formularios.
 */

describe('slugify', () => {
  test('pasa a minúsculas y une con guiones', () => {
    expect(slugify('Jefe de Cocina')).toBe('jefe-de-cocina');
  });

  test('no deja guiones sueltos al principio ni al final', () => {
    expect(slugify('  Cocinero  ')).toBe('cocinero');
    expect(slugify('--Office--')).toBe('office');
  });

  test('colapsa los guiones repetidos', () => {
    expect(slugify('Ayudante   de    cocina')).toBe('ayudante-de-cocina');
  });

  test('aguanta null, undefined y cadena vacía sin romper', () => {
    expect(slugify(null)).toBe('');
    expect(slugify(undefined)).toBe('');
    expect(slugify('')).toBe('');
  });

  test('nunca deja espacios, que romperían la dirección', () => {
    const casos = ['Jefe/a de partida', 'Mozo & almacén', 'Técnico (nivel 2)'];
    for (const c of casos) {
      expect(slugify(c)).not.toContain(' ');
    }
  });
});

describe('generateJobSlug', () => {
  test('junta puesto y empresa', () => {
    expect(generateJobSlug('Cocinero', 'Hotel Sur')).toBe('cocinero-at-hotel-sur');
  });

  test('si falta uno de los dos, usa el que haya', () => {
    expect(generateJobSlug('Cocinero', null)).toBe('cocinero');
    expect(generateJobSlug(null, 'Hotel Sur')).toBe('hotel-sur');
  });

  test('sin datos devuelve algo utilizable, no una cadena vacía', () => {
    // Una dirección vacía colgaría de la raíz del sitio.
    expect(generateJobSlug(null, null)).toBe('job');
  });
});

describe('etapas del proceso migratorio', () => {
  test('son trece y empiezan en seleccionado y acaban en bienvenido', () => {
    expect(JOURNEY_STAGES).toHaveLength(13);
    expect(JOURNEY_STAGES[0].key).toBe('seleccionado');
    expect(JOURNEY_STAGES.at(-1)?.key).toBe('bienvenido');
  });

  test('no hay dos etapas con la misma clave', () => {
    const claves = JOURNEY_STAGES.map((e) => e.key);
    expect(new Set(claves).size).toBe(claves.length);
  });

  test('el índice respeta el orden del proceso', () => {
    expect(getStageIndex('seleccionado')).toBe(0);
    expect(getStageIndex('expediente_presentado')).toBeGreaterThan(
      getStageIndex('inicio_proceso')
    );
    expect(getStageIndex('notificado')).toBe(getStageIndex('expediente_presentado') + 1);
    expect(getStageIndex('detalles_migratorios_finales')).toBe(getStageIndex('esperando_resolucion') + 1);
    expect(getStageIndex('bienvenido')).toBe(12);
  });

  test('una clave desconocida no revienta', () => {
    expect(getStageIndex('no-existe')).toBe(-1);
  });

  test('el progreso va de 0 a 100 y nunca se sale', () => {
    for (const etapa of JOURNEY_STAGES) {
      const p = getStageProgress(etapa.key);
      expect(p).toBeGreaterThanOrEqual(0);
      expect(p).toBeLessThanOrEqual(100);
    }
    expect(getStageProgress('bienvenido')).toBe(100);
  });
});

describe('validación de alta de cuenta', () => {
  const valido = {
    email: 'persona@ejemplo.com',
    password: 'unaContraseñaLarga',
    fullName: 'Ana Pérez',
    role: 'candidate',
    documentType: 'DNI',
    documentNumber: '12345678Z',
  };

  test('acepta un alta correcta', () => {
    expect(signUpSchema.safeParse(valido).success).toBe(true);
  });

  test('rechaza un correo que no lo es', () => {
    expect(signUpSchema.safeParse({ ...valido, email: 'no-es-un-correo' }).success).toBe(false);
  });

  test('rechaza contraseñas cortas', () => {
    expect(signUpSchema.safeParse({ ...valido, password: '123' }).success).toBe(false);
  });

  test('el candidato tiene que dar nombre y apellidos', () => {
    expect(signUpSchema.safeParse({ ...valido, fullName: 'Ana' }).success).toBe(false);
  });

  test('el candidato tiene que dar su documento', () => {
    expect(signUpSchema.safeParse({ ...valido, documentNumber: '' }).success).toBe(false);
  });

  test('a la empresa no se le pide documento', () => {
    expect(
      signUpSchema.safeParse({ ...valido, role: 'employer', fullName: 'Ana', documentNumber: undefined }).success
    ).toBe(true);
  });

  test('rechaza un rol inventado', () => {
    expect(signUpSchema.safeParse({ ...valido, role: 'administrador' }).success).toBe(false);
  });

  test('el inicio de sesión exige correo y contraseña', () => {
    expect(signInSchema.safeParse({ email: '', password: '' }).success).toBe(false);
  });
});

describe('qué dirección se le manda a Google Analytics', () => {
  test('una ficha del catálogo va sin el nombre de la persona', () => {
    expect(rutaParaAnalitica('/perfiles/maria-fernandez-vargas')).toBe('/perfiles/[perfil]');
  });

  test('tampoco se escapa el número largo de los importados', () => {
    expect(rutaParaAnalitica('/perfiles/jose-ramirez-40218837')).toBe('/perfiles/[perfil]');
  });

  test('ni por la query, que también puede llevarlo', () => {
    expect(rutaParaAnalitica('/perfiles/ana-lopez', '?ref=buscador')).toBe('/perfiles/[perfil]');
  });

  test('el listado del catálogo sí se informa entero', () => {
    expect(rutaParaAnalitica('/perfiles', '?city=Madrid')).toBe('/perfiles?city=Madrid');
  });

  test('una oferta o un artículo no identifican a nadie: van tal cual', () => {
    expect(rutaParaAnalitica('/empleos/cocinero-valencia')).toBe('/empleos/cocinero-valencia');
    expect(rutaParaAnalitica('/noticias/3-tipos-de-permiso-de-trabajo')).toBe(
      '/noticias/3-tipos-de-permiso-de-trabajo'
    );
  });

  test('la campaña de origen se conserva, que es para lo que se mide', () => {
    expect(rutaParaAnalitica('/empresas', '?utm_source=linkedin')).toBe(
      '/empresas?utm_source=linkedin'
    );
  });
});

describe('el estado de una oferta al guardarla', () => {
  test('un borrador sigue siendo un borrador', () => {
    // Esto llegó a estar roto: 'draft' no figuraba entre los estados válidos,
    // así que guardar un borrador lo publicaba.
    expect(normalizarEstado('draft')).toBe('draft');
  });

  test('se respetan los cinco estados que admite la base', () => {
    for (const estado of ['draft', 'published', 'paused', 'expired', 'archived']) {
      expect(normalizarEstado(estado)).toBe(estado);
    }
  });

  test('un valor que no se reconoce no publica nada', () => {
    expect(normalizarEstado('publicada')).toBe('draft');
    expect(normalizarEstado('')).toBe('draft');
    expect(normalizarEstado(undefined)).toBe('draft');
  });
});
