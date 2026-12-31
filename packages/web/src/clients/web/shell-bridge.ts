import { PurchaseError, isPurchaseErrorCode } from "../../core/types.ts";

// Bridge to the Tauri example apps (packages/win/Example, packages/linux/Example); absent in a plain browser.

/** The slice of `window.__TAURI__` (withGlobalTauri) the page uses. */
interface TauriGlobal {
  core: {
    invoke<T>(command: string, args?: Record<string, unknown>): Promise<T>;
  };
  event: {
    listen<T>(
      event: string,
      handler: (event: { payload: T }) => void,
    ): Promise<() => void>;
  };
}

function isTauriGlobal(value: unknown): value is TauriGlobal {
  return (
    typeof value === "object" &&
    value !== null &&
    "core" in value &&
    "event" in value
  );
}

/** An HRESULT as Windows prints it, such as 0x80070005. */
function hresultHex(hresult: unknown): string | null {
  return typeof hresult === "number" && Number.isInteger(hresult)
    ? `0x${(hresult >>> 0).toString(16).toUpperCase().padStart(8, "0")}`
    : null;
}

/** Turns a Rust `BridgeError { code, message, hresult? }` into the page's error type; Tauri's own refusals are strings. */
export function toPurchaseError(error: unknown): PurchaseError {
  if (typeof error === "object" && error !== null) {
    const code: unknown = Reflect.get(error, "code");
    const message: unknown = Reflect.get(error, "message");
    const hresult = hresultHex(Reflect.get(error, "hresult"));
    if (typeof message === "string") {
      const text = hresult ? `${message} (HRESULT ${hresult})` : message;
      if (isPurchaseErrorCode(code)) return new PurchaseError(code, text);
      if (typeof code === "string")
        return new PurchaseError("service-error", `${code}: ${text}`);
    }
  }
  return new PurchaseError("service-error", String(error));
}

export class ShellBridge {
  readonly #tauri: TauriGlobal;

  private constructor(tauri: TauriGlobal) {
    this.#tauri = tauri;
  }

  /** The shell injects `__TAURI__` before page scripts run; null in a browser. */
  static detect(): ShellBridge | null {
    const tauri: unknown = Reflect.get(globalThis, "__TAURI__");
    return isTauriGlobal(tauri) ? new ShellBridge(tauri) : null;
  }

  async invoke<T>(command: string, args?: Record<string, unknown>): Promise<T> {
    try {
      return await this.#tauri.core.invoke<T>(command, args);
    } catch (error) {
      throw toPurchaseError(error);
    }
  }

  listen<T>(event: string, handler: (payload: T) => void): Promise<() => void> {
    return this.#tauri.event.listen<T>(event, (message) =>
      handler(message.payload),
    );
  }
}
