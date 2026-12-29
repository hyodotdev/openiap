// The store on iOS and Android. Metro takes store.kepler.ts on Vega OS.
import {Platform} from 'react-native';
import {Iap, IapError} from '../src';
import type {IapPlatform} from './types';
import type {PurchaseErrorProps} from './utils/errorMapping';

export {Iap};

/** Whether the app runs on Amazon Vega OS. */
export const isVegaOS = (): boolean => false;

/** The platform whose OpenIAP types the store uses, or null without a store. */
export const currentPlatform = (): IapPlatform | null =>
  Platform.OS === 'ios' || Platform.OS === 'android' ? Platform.OS : null;

/** What the store said about a failure, or null when it is not a store failure. */
export const storeFailure = (error: unknown): PurchaseErrorProps | null =>
  error instanceof IapError
    ? ((error.details ?? {}) as PurchaseErrorProps)
    : null;
