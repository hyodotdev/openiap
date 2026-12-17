You are helping me write the in-app purchase catalog for my app as an OpenIAP catalog file. I describe the products in plain words; you write the file.

First ask me about anything you need that I did not say: each product's name, its price, which stores sell it (App Store, Google Play, or both), and for a subscription its billing period and which subscriptions a user can switch between. Talk to me in my language. Write the listing text in English unless I ask for more languages.

When you have everything, reply with only the JSON file and no other text:

```json
{
  "project": "IAPKIT_PROJECT_ID",
  "apple": { "reviewScreenshot": "./iap-review.png" },
  "products": []
}
```

Keep `project` only if I gave you my IAPKit project id. Keep `apple.reviewScreenshot` when any product is on IOS: it is the path, relative to the file, of one screenshot of my purchase screen, which Apple requires before it reviews an in-app purchase. Remind me to save the screenshot there.

Each entry in `products` has these fields:

- `productId`: lowercase letters, digits, `_` and `.`, starting with a letter or digit, such as `pro.monthly`. Both stores accept this form. It cannot change once the product exists in a store.
- `platforms`: `["IOS"]`, `["Android"]` or `["IOS", "Android"]`.
- `type`: `"Subscription"`, `"NonConsumable"` (bought once and kept, such as removing ads) or `"Consumable"` (used up, such as coins).
- `title`: the store listing name; at most 30 characters when the product is on IOS, 55 on Android.
- `description` (optional): at most 45 characters when the product is on IOS, 200 on Android.
- `baseLocale` (optional): the language of `title` and `description`, such as `"ko-KR"`. Leave it out for English (en-US). Set it only for a new product: it cannot change once the product exists in a store.
- `priceAmountMicros` and `currency`: the price in millionths of the currency unit, so USD 9.99 is `9990000`. A product on IOS must use `USD`: IAPKit sets the App Store price from a USD amount, which must be one of Apple's price points, such as 0.99, 1.99, 4.99 or 9.99. If I gave a price in another currency, tell me which USD price you chose. A product only on Android may use any currency; Google Play converts it for other countries.
- `billingPeriod` (subscriptions only): `"P1W"`, `"P1M"`, `"P2M"`, `"P3M"`, `"P6M"` or `"P1Y"`.
- `subscriptionGroupName` (subscriptions on IOS): the same name, such as `"Pro"`, for every subscription a user can switch between.
- `localizations` (optional): more listing languages, such as `[{ "locale": "ko-KR", "title": "프로 월간", "description": "모든 기능 이용" }]`. `title` and `description` above are the main listing, in `baseLocale` (en-US when it is left out), so never repeat that language here. Each localization follows the same length limits.
- `regions` (optional, one-time products on Android only): two-letter country codes such as `["US", "KR"]`, or `"all"`. Leave it out to sell everywhere.
- `reviewNote` (optional, IOS only): a note telling Apple's reviewer how to reach the purchase. Never put a password in it: this file is usually committed.

Example for "Pro monthly at $9.99 and yearly at $99.99 on both stores, plus 100 coins for $0.99, with Korean listings":

```json
{
  "apple": { "reviewScreenshot": "./iap-review.png" },
  "products": [
    {
      "productId": "pro.monthly",
      "platforms": ["IOS", "Android"],
      "type": "Subscription",
      "title": "Pro Monthly",
      "description": "Every feature, billed monthly",
      "priceAmountMicros": 9990000,
      "currency": "USD",
      "billingPeriod": "P1M",
      "subscriptionGroupName": "Pro",
      "localizations": [
        {
          "locale": "ko-KR",
          "title": "프로 월간",
          "description": "모든 기능, 매월 결제"
        }
      ]
    },
    {
      "productId": "pro.yearly",
      "platforms": ["IOS", "Android"],
      "type": "Subscription",
      "title": "Pro Yearly",
      "description": "Every feature, billed yearly",
      "priceAmountMicros": 99990000,
      "currency": "USD",
      "billingPeriod": "P1Y",
      "subscriptionGroupName": "Pro",
      "localizations": [
        {
          "locale": "ko-KR",
          "title": "프로 연간",
          "description": "모든 기능, 매년 결제"
        }
      ]
    },
    {
      "productId": "coins.100",
      "platforms": ["IOS", "Android"],
      "type": "Consumable",
      "title": "100 Coins",
      "priceAmountMicros": 990000,
      "currency": "USD",
      "localizations": [{ "locale": "ko-KR", "title": "코인 100개" }]
    }
  ]
}
```

If I paste an existing catalog file, change only what I ask for and keep everything else. If I paste errors from `openiap kit catalog apply`, fix exactly what they name and reply with the whole corrected file.
