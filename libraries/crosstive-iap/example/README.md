# crosstive-iap example

The same screens as the React Native and Expo examples, on `@crosstive/router`.

```bash
bun install --frozen-lockfile
bun run ios      # or: bun run android
```

`crosstive run` writes `ios/` and `android/` from `crosstive.json`, so neither folder is committed.

## Android stores

A connected Quest links Meta Horizon, a Fire device links Amazon, and anything else links Google Play. To choose one yourself:

```bash
bunx crosstive build android --no-compile
cd android && ./gradlew assembleDebug -PopeniapStore=amazon
```

## Purchase verification

```bash
cp .env.example .env
```

Set `IAPKIT_API_KEY` to an `openiap-kit_pk_` publishable key; these values are compiled into the app, so never use a secret key. For **Local (IAPKit)**, set `IAPKIT_BASE_URL` to an origin the device can reach. Without a key the example starts on **None (Skip)**, which leaves purchases unfinished.

`src/utils/purchaseFlow.ts` holds the purchase flow both purchase screens share.
