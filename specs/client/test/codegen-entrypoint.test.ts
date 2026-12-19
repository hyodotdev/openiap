import { describe, expect, it } from 'vitest';
import { CodeGenerator, LANGUAGE_OUTPUT_PATHS, SUPPORTED_LANGUAGES, normalizeLanguages } from '../codegen/index.js';
import { GENERATED_SYNC_MANIFEST, generatedSourceFileName } from '../generated-sync-manifest.mjs';

describe('code generator entrypoint', () => {
  it('defaults to every implemented language', () => {
    expect(normalizeLanguages()).toEqual(SUPPORTED_LANGUAGES);
    expect(() => new CodeGenerator()).not.toThrow();
  });

  it('rejects unknown and empty language requests', () => {
    expect(() => normalizeLanguages(['kotln'])).toThrow('Unsupported codegen language: kotln');
    expect(() => normalizeLanguages([])).toThrow('At least one codegen language is required');
    expect(
      () =>
        new CodeGenerator({
          // @ts-expect-error The constructor must reject languages outside the typed list at runtime.
          languages: ['kotln'],
        }),
    ).toThrow('Unsupported codegen language: kotln');
  });

  it('deduplicates validated language requests without changing order', () => {
    expect(normalizeLanguages(['kotlin', 'swift', 'kotlin'])).toEqual(['kotlin', 'swift']);
  });

  it('derives every producer output filename from the sync manifest', () => {
    const generatedGroups = Object.entries(GENERATED_SYNC_MANIFEST)
      .filter(([, definition]) => definition.generated)
      .map(([groupName]) => groupName)
      .sort();

    expect([...SUPPORTED_LANGUAGES].sort()).toEqual(generatedGroups);
    expect(LANGUAGE_OUTPUT_PATHS).toEqual(
      Object.fromEntries(SUPPORTED_LANGUAGES.map((language) => [language, generatedSourceFileName(language)])),
    );
  });
});
