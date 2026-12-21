import { describe, expect, test } from 'bun:test';
import { resolveCountryCode, paisDeOrigen, variantesDePais, countryName } from '../components/ui/country-flag';

describe('banderas de país', () => {
  test('reconoce códigos y nombres en varios idiomas', () => {
    expect(resolveCountryCode('PE')).toBe('PE');
    expect(resolveCountryCode('Perú')).toBe('PE');
    expect(resolveCountryCode('peru')).toBe('PE');
    expect(resolveCountryCode('República Dominicana')).toBe('DO');
    expect(resolveCountryCode('Brazil')).toBe('BR');
    expect(resolveCountryCode('Algérie')).toBe('DZ');
    expect(resolveCountryCode('Guiné-Bissau')).toBe('GW');
    expect(resolveCountryCode('Costa rica')).toBe('CR');
    expect(resolveCountryCode('Otra')).toBeNull();
    expect(resolveCountryCode('ZZ')).toBeNull();
  });

  test('sin país de origen o con «Otra», usa dónde vive salvo España', () => {
    expect(paisDeOrigen('PE', 'España')).toBe('PE');
    expect(paisDeOrigen('Otra', 'Honduras')).toBe('Honduras');
    expect(paisDeOrigen(null, 'Perú')).toBe('Perú');
    expect(paisDeOrigen(null, 'España')).toBeNull();
    expect(paisDeOrigen('Otra', null)).toBeNull();
  });

  test('variantes para filtrar y nombre en castellano', () => {
    const v = variantesDePais('PE');
    expect(v).toContain('PE');
    expect(v).toContain('Perú');
    expect(v).toContain('Peru');
    expect(countryName('HN')).toBe('Honduras');
    expect(countryName('Brazil')).toBe('Brasil');
  });
});
