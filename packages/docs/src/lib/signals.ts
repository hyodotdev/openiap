import { signal } from '@preact/signals-react';
import { readPreference, savePreference } from './storage';

/** One tab per language; each language lists the platforms its code runs on. */
export const CODE_LANGUAGE_GROUPS = [
  { label: 'Swift', platforms: { swift: 'iOS / macOS' } },
  { label: 'Kotlin', platforms: { kotlin: 'Android', kmp: 'KMP' } },
  {
    label: 'TypeScript',
    platforms: { typescript: 'Expo / React Native', web: 'Web / Linux' },
  },
  { label: 'Dart', platforms: { dart: 'Flutter' } },
  { label: 'C#', platforms: { csharp: 'MAUI' } },
  { label: 'GDScript', platforms: { gdscript: 'Godot' } },
  { label: 'Rust', platforms: { rust: 'Windows' } },
] as const;

type KeysOfEach<T> = T extends unknown ? keyof T : never;

export type CodeLanguage = KeysOfEach<
  (typeof CODE_LANGUAGE_GROUPS)[number]['platforms']
>;

export const DEFAULT_CODE_LANGUAGE: CodeLanguage = 'swift';
const CODE_LANGUAGE_STORAGE_KEY = 'openiap-docs-code-language';

const getStoredCodeLanguage = (): CodeLanguage => {
  const isCodeLanguage = (value: string | null): value is CodeLanguage =>
    value !== null &&
    CODE_LANGUAGE_GROUPS.some(({ platforms }) =>
      Object.keys(platforms).includes(value)
    );
  const storedLanguage = readPreference(CODE_LANGUAGE_STORAGE_KEY);
  return isCodeLanguage(storedLanguage)
    ? storedLanguage
    : DEFAULT_CODE_LANGUAGE;
};

export const codeLanguageSignal = signal<CodeLanguage>(getStoredCodeLanguage());

export const setCodeLanguage = (language: CodeLanguage): void => {
  codeLanguageSignal.value = language;
  savePreference(CODE_LANGUAGE_STORAGE_KEY, language);
};

// Search Modal state - use boolean directly
export const searchModalSignal = signal(false);

export const openSearchModal = () => {
  searchModalSignal.value = true;
};

export const closeSearchModal = () => {
  searchModalSignal.value = false;
};

export interface CommerceArchitecturePart {
  label: string;
  title: string;
  description: string;
  reference: string;
  referenceLabel: string;
  step?: number;
  packageName?: string;
}

export interface CommerceArchitectureModalState {
  part: CommerceArchitecturePart;
  onShowExample: (step: number) => void;
  onClose: () => void;
}

export const commerceArchitectureModalSignal =
  signal<CommerceArchitectureModalState | null>(null);

export const subscribeToCommerceArchitecture = (
  onStoreChange: () => void
): (() => void) => commerceArchitectureModalSignal.subscribe(onStoreChange);

export const getCommerceArchitectureSnapshot =
  (): CommerceArchitectureModalState | null =>
    commerceArchitectureModalSignal.value;

export const openCommerceArchitectureModal = (
  modal: CommerceArchitectureModalState
): void => {
  commerceArchitectureModalSignal.value = modal;
};

export const closeCommerceArchitectureModal = (): void => {
  commerceArchitectureModalSignal.value = null;
};
