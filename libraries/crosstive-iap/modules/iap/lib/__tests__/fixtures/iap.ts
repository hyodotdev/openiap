// Stands in for the generated native module: every member is a jest mock, and
// `emit` sends a store event to the listeners.
import type {Json} from 'crosstive';
import type {IapModule} from '../../../src';

export class IapError extends Error {
  readonly code = 'failed';
  constructor(readonly details?: Json) {
    super('The store failed');
  }
}

const listeners = new Map<string, Set<(value: Json) => void>>();

const event = (name: string) =>
  jest.fn((listener: (value: Json) => void) => {
    const own = listeners.get(name) ?? new Set();
    listeners.set(name, own);
    own.add(listener);
    return {remove: jest.fn(() => void own.delete(listener))};
  });

type Mocked = {
  [K in keyof IapModule]: jest.MockedFunction<IapModule[K]>;
};

const members = new Map<string, unknown>();

/** Unknown members appear on first use and resolve null. */
export const Iap = new Proxy({} as Mocked, {
  get(_target, name: string) {
    if (!members.has(name)) {
      members.set(
        name,
        /^on[A-Z]/.test(name) ? event(name) : jest.fn(async () => null),
      );
    }
    return members.get(name);
  },
});

export const emit = (name: keyof IapModule, value: unknown): void => {
  for (const listener of [...(listeners.get(name) ?? [])]) {
    listener(value as Json);
  }
};

export const listenerCount = (name: keyof IapModule): number =>
  listeners.get(name)?.size ?? 0;

export const resetIap = (): void => {
  members.clear();
  listeners.clear();
};
