/** Runs work with the same key one after another, in the order it was asked for. */
export class Turns {
  /** The newest run of each key that has not finished. */
  readonly #newest = new Map<string, Promise<unknown>>();

  run<T>(key: string, work: () => Promise<T>): Promise<T> {
    const turn = (this.#newest.get(key) ?? Promise.resolve()).then(work, work);
    this.#newest.set(key, turn);
    const done = (): void => {
      if (this.#newest.get(key) === turn) this.#newest.delete(key);
    };
    turn.then(done, done);
    return turn;
  }
}
