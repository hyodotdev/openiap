import { useSyncExternalStore, type ReactElement, type ReactNode } from 'react';
import StaticExamples from './StaticExamples';
import { useStaticExamples } from '../hooks/useStaticExamples';
import {
  CODE_LANGUAGE_GROUPS,
  DEFAULT_CODE_LANGUAGE,
  codeLanguageSignal,
  setCodeLanguage,
  type CodeLanguage,
} from '../lib/signals';

interface LanguageTabsProps {
  children: Partial<Record<CodeLanguage, ReactNode>>;
}

interface Platform {
  id: CodeLanguage;
  label: string;
}

const GROUPS = CODE_LANGUAGE_GROUPS.map(({ label, platforms }) => ({
  label,
  platforms: Object.entries(platforms).map(
    ([id, platform]): Platform => ({ id: id as CodeLanguage, label: platform })
  ),
}));

const subscribeToCodeLanguage = (onStoreChange: () => void): (() => void) =>
  codeLanguageSignal.subscribe(onStoreChange);

const getCodeLanguageSnapshot = (): CodeLanguage => codeLanguageSignal.value;

const getCodeLanguageServerSnapshot = (): CodeLanguage => DEFAULT_CODE_LANGUAGE;

function LanguageTabs({ children }: LanguageTabsProps): ReactElement | null {
  const isStatic = useStaticExamples();
  const preferred = useSyncExternalStore(
    subscribeToCodeLanguage,
    getCodeLanguageSnapshot,
    getCodeLanguageServerSnapshot
  );
  const groups = GROUPS.map(({ label, platforms }) => ({
    label,
    platforms: platforms.filter(({ id }) => children[id] !== undefined),
  })).filter(({ platforms }) => platforms.length > 0);

  // A block without the preferred platform shows the same language, then the first tab.
  const preferredLabel = GROUPS.find(({ platforms }) =>
    platforms.some(({ id }) => id === preferred)
  )?.label;
  const group =
    groups.find(({ label }) => label === preferredLabel) ?? groups[0];
  if (!group) return null;
  const active =
    group.platforms.find(({ id }) => id === preferred) ?? group.platforms[0];

  const examples = groups.flatMap(({ label, platforms }) =>
    platforms
      .filter(({ id }) => isStatic || id !== active.id)
      .map((platform) => (
        <details key={platform.id}>
          <summary>
            {label} ({platform.label}) example
          </summary>
          {children[platform.id]}
        </details>
      ))
  );

  if (isStatic) return <>{examples}</>;

  return (
    <div className="language-tabs">
      <div
        className="language-tabs-header"
        role="group"
        aria-label="Code language"
      >
        {groups.map(({ label, platforms }) => (
          <button
            key={label}
            type="button"
            className={`language-tab ${label === group.label ? 'active' : ''}`}
            aria-pressed={label === group.label}
            onClick={() => {
              if (label !== group.label) setCodeLanguage(platforms[0].id);
            }}
          >
            {label}
          </button>
        ))}
      </div>
      <div
        className="language-platforms"
        role="group"
        aria-label={`${group.label} platform`}
      >
        {group.platforms.length === 1 ? (
          <span className="language-platform active">{active.label}</span>
        ) : (
          group.platforms.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              className={`language-platform ${id === active.id ? 'active' : ''}`}
              aria-pressed={id === active.id}
              onClick={() => setCodeLanguage(id)}
            >
              {label}
            </button>
          ))
        )}
      </div>
      <div className="language-tabs-content">{children[active.id]}</div>
      <StaticExamples>{examples}</StaticExamples>
    </div>
  );
}

export default LanguageTabs;
