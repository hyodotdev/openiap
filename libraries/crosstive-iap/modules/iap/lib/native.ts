// The one place that touches the native module. The spec passes the schema's
// JSON forms, so each caller names the type it expects back.
import type {Json} from 'crosstive';
import {Platform} from 'react-native';
import {Iap, IapError, type IapModule} from '../src';
import type {IapPlatform} from './types';
import {
  createPurchaseErrorFromPlatform,
  type PurchaseErrorProps,
} from './utils/errorMapping';

export {Iap};

/** An OpenIAP input in the form the native module takes. */
export const json = (value: object | null | undefined): Json =>
  (value ?? null) as Json;

/** The store platform, or an error where there is no store. */
export const storePlatform = (): IapPlatform => {
  if (Platform.OS === 'ios' || Platform.OS === 'android') return Platform.OS;
  throw new Error(`Unsupported platform: ${Platform.OS}`);
};

/**
 * Calls the native module. A store failure becomes a `PurchaseError`; `context`
 * fills the fields the store left out.
 */
export async function callStore<T>(
  call: (iap: IapModule) => Promise<unknown>,
  context: PurchaseErrorProps = {},
): Promise<T> {
  const platform = storePlatform();
  try {
    return (await call(Iap)) as T;
  } catch (error) {
    if (!(error instanceof IapError)) throw error;
    const reported = Object.entries(error.details ?? {}).filter(
      ([, value]) => value != null,
    );
    throw createPurchaseErrorFromPlatform(
      {...context, ...Object.fromEntries(reported)},
      platform,
    );
  }
}

/** Calls an operation only one platform has. */
export async function callStoreOn<T>(
  platform: IapPlatform,
  operation: string,
  call: (iap: IapModule) => Promise<unknown>,
  context?: PurchaseErrorProps,
): Promise<T> {
  if (Platform.OS !== platform) {
    const name = platform === 'ios' ? 'iOS' : 'Android';
    throw new Error(`${operation} is only available on ${name}`);
  }
  return callStore(call, context);
}
