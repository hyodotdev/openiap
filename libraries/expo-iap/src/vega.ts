import {Platform} from 'react-native';
import type {VegaModule} from './vega-adapter';

export const isVegaOS = (): boolean => {
  return String(Platform.OS).toLowerCase() === 'kepler';
};

export const getVegaIapModule = (): VegaModule | null => {
  return null;
};
