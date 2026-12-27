import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import type {PurchaseInput} from '../../types';
import {
  createFirstPurchaseNotice,
  FIRST_PURCHASE_NOTICE,
  type FirstPurchaseNoticeSignals,
} from '../firstPurchaseNotice';

const flush = () => new Promise<void>((done) => setTimeout(done, 0));

const purchase = {purchaseState: 'purchased'} as PurchaseInput;

const setup = (
  overrides: Partial<Omit<FirstPurchaseNoticeSignals, 'log'>> = {},
) => {
  const signals = {
    isDebugBuild: () => true,
    isTestRunner: () => false,
    claim: jest.fn(async () => true),
    ...overrides,
    log: jest.fn(),
  };
  return {...signals, show: createFirstPurchaseNotice(signals)};
};

describe('first purchase notice', () => {
  it('is the shared text', () => {
    const {consoleNotice} = JSON.parse(
      readFileSync(
        resolve(
          __dirname,
          '../../../../../../../packages/docs/community-touchpoints.json',
        ),
        'utf8',
      ),
    ) as {consoleNotice: string[]};
    expect(FIRST_PURCHASE_NOTICE).toBe(consoleNotice.join('\n'));
  });

  it('prints once per process', async () => {
    const {show, claim, log} = setup();
    show(purchase);
    show(purchase);
    await flush();
    expect(claim).toHaveBeenCalledTimes(1);
    expect(log.mock.calls).toEqual([[FIRST_PURCHASE_NOTICE]]);
  });

  it.each([
    ['a release build', {isDebugBuild: () => false}],
    ['a test runner', {isTestRunner: () => true}],
    ['an install that printed it', {claim: jest.fn(async () => false)}],
    ['a failed claim', {claim: jest.fn(() => Promise.reject(new Error()))}],
  ])('stays silent in %s', async (_name, overrides) => {
    const {show, log} = setup(overrides);
    show(purchase);
    await flush();
    expect(log).not.toHaveBeenCalled();
  });

  it('waits for a completed purchase', async () => {
    const {show, claim, log} = setup();
    show({...purchase, purchaseState: 'pending'} as PurchaseInput);
    await flush();
    expect(claim).not.toHaveBeenCalled();
    expect(log).not.toHaveBeenCalled();
    show(purchase);
    await flush();
    expect(log).toHaveBeenCalledTimes(1);
  });
});
