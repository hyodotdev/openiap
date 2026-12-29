/**
 * Orders useIAP's reads of one list, which can resolve out of order. A result
 * publishes only when no newer read has published, so a failed newer read lets
 * an older result through. Synced to the other React Native packages.
 */
export class ReadOrder {
  private started = 0;
  private published = 0;
  private purchasedAt = 0;
  private appReads = 0;
  private isHookReading = false;

  /** Whether the app, not the hook, read the list since the last purchase. */
  get isReadByApp(): boolean {
    return this.appReads > 0;
  }

  /** Runs `query` at once and publishes its result unless it is stale. */
  async read<T>(
    query: () => Promise<T>,
    publish: (result: T) => void,
  ): Promise<T> {
    const read = ++this.started;
    const isAppRead = !this.isHookReading;
    if (isAppRead) this.appReads += 1;
    try {
      const result = await query();
      if (read > this.published) {
        this.published = read;
        publish(result);
      }
      return result;
    } catch (error) {
      // A failed read leaves the list for the hook to refresh.
      if (isAppRead && read > this.purchasedAt) this.appReads -= 1;
      throw error;
    }
  }

  /** Makes every read that has started stale, because a purchase arrived. */
  invalidate(): void {
    this.purchasedAt = this.published = ++this.started;
    this.appReads = 0;
  }

  /** Runs a read of the hook's own; `run` must call `read` synchronously. */
  refresh<T>(run: () => T): T {
    this.isHookReading = true;
    try {
      return run();
    } finally {
      this.isHookReading = false;
    }
  }
}
