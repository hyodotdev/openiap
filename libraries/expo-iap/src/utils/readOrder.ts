/**
 * Orders useIAP's reads of one list, which can resolve out of order. A result
 * publishes only when no newer read has published, so a failed newer read lets
 * an older result through. Synced to the other React Native packages.
 */
export class ReadOrder {
  private started = 0;
  private published = 0;
  private byApp = 0;

  /** How many reads the app started, rather than the hook. */
  get appReads(): number {
    return this.byApp;
  }

  /** Starts a read; the returned function says whether its result may publish. */
  start(): () => boolean {
    const read = ++this.started;
    this.byApp += 1;
    return () => {
      if (read <= this.published) return false;
      this.published = read;
      return true;
    };
  }

  /** Makes every read that has started stale, as a purchase does. */
  invalidate(): void {
    this.published = ++this.started;
  }

  /** Runs a read of the hook's own; `read` must call `start` synchronously. */
  refresh<T>(read: () => T): T {
    const {byApp} = this;
    try {
      return read();
    } finally {
      this.byApp = byApp;
    }
  }
}
