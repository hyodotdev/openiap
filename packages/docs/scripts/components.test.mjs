import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { readFile, readdir } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import { fileURLToPath } from 'node:url';
import { createServer, transformWithEsbuild } from 'vite';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Route, Routes, StaticRouter } from 'react-router-dom';
import { canonicalPaths } from './prerender.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
let vite;
const load = async (path) => (await vite.ssrLoadModule(path)).default;
const at = (location, element) => h(StaticRouter, { location }, element);
// The interactive view, without the no-JavaScript fallback.
const visible = (html) => html.replace(/<noscript>[\s\S]*?<\/noscript>/g, '');

before(async () => {
  vite = await createServer({
    root,
    server: { middlewareMode: true },
    appType: 'custom',
    ssr: { resolve: { externalConditions: ['node', 'module-sync'] } },
  });
});

after(() => vite.close());

test('opens the platform tab that holds the linked anchor', async () => {
  const PlatformTabs = await load('/src/components/PlatformTabs.tsx');
  const tabs = {
    ios: h('p', null, 'ios-content'),
    android: h('div', null, [
      h('h4', { key: 'h', id: 'external-payments-830---japan-only' }, 'Title'),
      h('p', { key: 'p' }, 'android-content'),
    ]),
    horizon: h('p', null, 'horizon-content'),
  };
  const render = (location) =>
    visible(
      renderToStaticMarkup(at(location, h(PlatformTabs, { children: tabs })))
    );

  const anchored = render('/guide#external-payments-830---japan-only');
  assert(anchored.includes('android-content'));
  assert(!anchored.includes('ios-content'));
  assert.match(anchored, /aria-pressed="true"[^>]*>Android</);

  // A hash that names a platform still selects it.
  assert(render('/types#product-horizon').includes('horizon-content'));
  const plain = render('/guide');
  assert(plain.includes('ios-content'));
  assert.match(plain, /role="group" aria-label="Platform"/);
  assert.equal(plain.match(/aria-pressed="true"/g)?.length, 1);
});

test('marks the selected code language', async () => {
  const LanguageTabs = await load('/src/components/LanguageTabs.tsx');
  const html = visible(
    renderToStaticMarkup(
      h(LanguageTabs, {
        children: { swift: h('code', null, 'a'), kotlin: h('code', null, 'b') },
      })
    )
  );
  assert.match(html, /role="group" aria-label="Code language"/);
  assert.match(html, /aria-pressed="true"[^>]*>Swift</);
  assert.match(html, /aria-pressed="false"[^>]*>Kotlin</);
});

test('groups the code tabs by language and names each platform', async () => {
  const LanguageTabs = await load('/src/components/LanguageTabs.tsx');
  const { setCodeLanguage } = await vite.ssrLoadModule('/src/lib/signals.ts');
  const render = (...keys) =>
    visible(
      renderToStaticMarkup(
        h(LanguageTabs, {
          children: Object.fromEntries(
            keys.map((key) => [key, h('code', null, `${key}-code`)])
          ),
        })
      )
    );

  setCodeLanguage('swift');
  const html = render('swift', 'kotlin', 'typescript', 'kmp', 'web', 'rust');
  const tabs = [...html.matchAll(/class="language-tab [^>]*>([^<]+)</g)];
  assert.deepEqual(
    tabs.map(([, label]) => label),
    ['Swift', 'Kotlin', 'TypeScript', 'Rust']
  );
  assert.match(html, /<span class="language-platform active">iOS \/ macOS</);

  const platform = (html) =>
    html.match(/class="language-platform active"[^>]*>([^<]+)</)?.[1];
  for (const [key, label] of [
    ['rust', 'Windows'],
    ['csharp', 'MAUI'],
  ])
    assert.equal(platform(render(key)), label);
});

test('opens the page that holds the linked release anchor', async () => {
  const Pagination = await load('/src/components/Pagination.tsx');
  const notes = Array.from({ length: 12 }, (_, index) =>
    h('section', { key: `note-${index}` }, [
      h('h4', { key: 'title', id: `note-${index}` }, `Note ${index}`),
      index === 8 && h('span', { key: 'alias', id: 'tag-alias' }),
    ])
  );
  const render = (location) =>
    renderToStaticMarkup(
      at(location, h(Pagination, { itemsPerPage: 5 }, notes))
    );

  const aliased = render('/docs/updates/releases#tag-alias');
  assert(aliased.includes('Note 8'));
  assert(!aliased.includes('Note 0'));
  assert(render('/docs/updates/releases#note-11').includes('Note 11'));
  assert(render('/docs/updates/releases#missing').includes('Note 0'));
  assert(render('/docs/updates/releases').includes('Note 0'));
});

test('renders one main landmark on every layout', async () => {
  const Layout = await load('/src/components/Layout.tsx');
  const DocsShell = await load('/src/components/DocsShell.tsx');
  const page = h('h1', null, 'Page');
  const render = (location) =>
    renderToStaticMarkup(
      at(
        location,
        h(Routes, null, [
          h(Route, { key: 'layout', path: '/', element: h(Layout) }, [
            h(Route, {
              key: 'docs',
              path: 'docs/*',
              element: h(DocsShell, {
                nav: () => null,
                navLabel: 'docs navigation',
                children: page,
              }),
            }),
            h(Route, { key: 'page', path: '*', element: page }),
          ]),
        ])
      )
    );

  const docs = render('/docs/getting-started');
  assert.equal(docs.match(/<main\b/g)?.length, 1);
  assert.match(docs, /<main[^>]*class="docs-content"/);
  assert.match(docs, /aria-label="Close navigation"/);
  for (const path of ['/', '/docsearch']) {
    assert.equal(render(path).match(/<main\b/g)?.length, 1, path);
  }
});

test('exposes search as a labelled dialog', async () => {
  const SearchModal = await load('/src/components/SearchModal.tsx');
  const render = (isOpen) =>
    renderToStaticMarkup(
      at('/', h(SearchModal, { isOpen, onClose: () => {} }))
    );
  assert.equal(
    render(false),
    '<dialog class="search-modal" aria-label="API search"></dialog>'
  );
  const open = render(true);
  assert.match(open, /<input[^>]*aria-label="Search APIs"/);
  assert.match(open, /<button[^>]*aria-label="Close search"/);
});

test('keeps preferences in memory when storage is blocked', async () => {
  const { readPreference, savePreference } = await vite.ssrLoadModule(
    '/src/lib/storage.ts'
  );
  const saved = new Map();
  const storages = {
    blocked: {
      get localStorage() {
        throw new Error('SecurityError');
      },
    },
    working: {
      localStorage: {
        getItem: (key) => saved.get(key) ?? null,
        setItem: (key, value) => saved.set(key, value),
        removeItem: (key) => saved.delete(key),
      },
    },
  };
  try {
    globalThis.window = storages.blocked;
    assert.equal(readPreference('theme'), null);
    assert.doesNotThrow(() => savePreference('theme', 'dark'));
    globalThis.window = storages.working;
    savePreference('theme', 'dark');
    assert.equal(readPreference('theme'), 'dark');
    savePreference('theme', null);
    assert.equal(readPreference('theme'), null);
  } finally {
    delete globalThis.window;
  }
  // Prerender has no window at all.
  assert.equal(readPreference('theme'), null);
});

test('applies the theme before first paint, even with storage blocked', async () => {
  const html = await readFile(
    new URL('../index.html', import.meta.url),
    'utf8'
  );
  // Inline head scripts are the bare <script> blocks; module scripts carry attributes.
  const scripts = html
    .split('<script>')
    .slice(1)
    .map((part) => part.slice(0, part.indexOf('</script>')));
  assert.equal(scripts.length, 1, 'expected one inline head script');
  const isDark = (stored, prefersDark) => {
    const classes = new Set();
    runInNewContext(scripts[0], {
      localStorage: {
        getItem: () => {
          if (stored instanceof Error) throw stored;
          return stored;
        },
      },
      matchMedia: () => ({ matches: prefersDark }),
      document: { documentElement: { classList: classes } },
    });
    return classes.has('dark');
  };
  assert.equal(isDark(new Error('SecurityError'), true), true);
  assert.equal(isDark(new Error('SecurityError'), false), false);
  assert.equal(isDark(null, true), true);
  assert.equal(isDark('light', true), false);
  assert.equal(isDark('dark', false), true);
});

test('search signatures match the client schema', async () => {
  const { apiData } = await vite.ssrLoadModule('/src/lib/searchData.ts');
  const schemaDir = new URL('../../../specs/client/schema/', import.meta.url);
  let schema = '';
  for (const file of (await readdir(schemaDir)).sort()) {
    if (file.endsWith('.graphql'))
      schema += await readFile(new URL(file, schemaDir), 'utf8');
  }
  schema = schema.replace(/"""[\s\S]*?"""/g, '').replace(/#.*$/gm, '');
  const operations = new Map();
  for (const [, fields] of schema.matchAll(
    /type\s+(?:Query|Mutation|Subscription)\s*\{([\s\S]*?)\n\}/g
  )) {
    for (const [, name, args = '', returns] of fields.matchAll(
      /^\s*(\w+)\s*(?:\(([\s\S]*?)\))?\s*:\s*([\w![\]]+)/gm
    )) {
      const parameters = args
        .trim()
        .split(/\s*\n\s*|,\s*/)
        .filter(Boolean);
      operations.set(name, { parameters: parameters.join(', '), returns });
    }
  }
  assert(operations.has('requestPurchase'), 'schema operations not found');
  const signed = apiData.filter((item) => item.returns !== undefined);
  // Only these entries are not schema operations; a typo'd title fails here.
  assert.deepEqual(
    signed
      .filter((item) => !operations.has(item.title))
      .map((item) => item.title),
    [
      'iOS External Purchase',
      'Debugging & Logging',
      'Enable Logging',
      'Android basePlanId Limitation',
    ]
  );
  const checked = signed.filter((item) => operations.has(item.title));
  assert(checked.length > 40);
  for (const { title, parameters, returns } of checked) {
    assert.deepEqual({ parameters, returns }, operations.get(title), title);
  }
});

test('search reaches every docs page', async () => {
  const { apiData } = await vite.ssrLoadModule('/src/lib/searchData.ts');
  const pages = await canonicalPaths(
    fileURLToPath(new URL('../src/pages', import.meta.url))
  );
  const searchable = new Set(apiData.map((item) => item.path.split('#')[0]));
  assert.deepEqual(
    pages.filter((path) => path.startsWith('/docs/') && !searchable.has(path)),
    []
  );
  assert.deepEqual(
    [...searchable].filter(
      (path) => path.startsWith('/docs/') && !pages.includes(path)
    ),
    []
  );
});

test('keeps Tab among the drawer elements a keyboard can reach', async () => {
  const { handleDrawerKey } = await vite.ssrLoadModule('/src/lib/focusTrap.ts');
  let focused = null;
  const element = (name, tabIndex = 0, rendered = true) => ({
    name,
    tabIndex,
    getClientRects: () => ({ length: rendered ? 1 : 0 }),
    closest: () => null,
    focus() {
      focused = this;
    },
  });
  const close = element('close');
  const collapsedLink = element('collapsed link', -1);
  const summary = element('summary');
  const hiddenLink = element('hidden link', 0, false);
  const lastLink = element('last link');
  // Unreachable elements sit at both ends, so wrapping only works if they are skipped.
  const items = [hiddenLink, close, summary, lastLink, collapsedLink];
  let selector = '';
  const drawer = {
    querySelectorAll: (query) => ((selector = query), items),
    contains: (node) => items.includes(node),
  };
  const outside = { closest: () => null };
  const inSearchDialog = {
    closest: (query) => (query === 'dialog[open]' ? {} : null),
  };
  const press = (
    key,
    active,
    { shiftKey = false, defaultPrevented = false } = {}
  ) => {
    focused = null;
    const event = {
      key,
      shiftKey,
      defaultPrevented,
      preventDefault() {
        this.defaultPrevented = true;
      },
    };
    let closed = false;
    handleDrawerKey(event, drawer, active, () => (closed = true));
    return { prevented: event.defaultPrevented && !defaultPrevented, closed };
  };

  // Wraps at both ends, skipping collapsed and unrendered links.
  assert.deepEqual(press('Tab', lastLink), { prevented: true, closed: false });
  assert.equal(focused, close);
  assert.equal(press('Tab', close, { shiftKey: true }).prevented, true);
  assert.equal(focused, lastLink);
  assert.match(selector, /summary/);
  assert.match(selector, /\[tabindex\]/);
  // Inside the drawer, the browser moves focus.
  assert.equal(press('Tab', summary).prevented, false);
  assert.equal(focused, null);
  // Focus that escaped the drawer comes back.
  assert.equal(press('Tab', outside).prevented, true);
  assert.equal(focused, close);
  assert.equal(press('Escape', lastLink).closed, true);
  // The search modal over the drawer, or a handler that already acted, owns the key.
  assert.deepEqual(press('Tab', inSearchDialog), {
    prevented: false,
    closed: false,
  });
  assert.equal(press('Escape', inSearchDialog).closed, false);
  assert.deepEqual(press('Tab', lastLink, { defaultPrevented: true }), {
    prevented: false,
    closed: false,
  });
  assert.equal(focused, null);
});

test('custom verifier example rejects evidence for another purchase or environment', async () => {
  const source = await readFile(
    new URL('../src/pages/docs/features/validation.tsx', import.meta.url),
    'utf8'
  );
  const snippets = [
    ...source.matchAll(
      /<CodeBlock language="typescript">\{`([\s\S]*?)`\}<\/CodeBlock>/g
    ),
  ];
  const snippet = snippets.find(([, code]) =>
    code.includes('myVerifier.verify')
  )?.[1];
  assert.ok(snippet, 'the published custom verifier example exists');
  const purchase = {
    id: 'tx-1',
    productId: 'premium',
    store: 'apple',
    storeId: 'apple',
  };
  const valid = {
    valid: true,
    productId: 'premium',
    store: 'apple',
    storeId: 'apple',
    environment: 'Production',
  };
  for (const [changes, accepted] of [
    [{}, true],
    [{ productId: 'cheap' }, false],
    [{ productId: undefined }, false],
    [{ store: 'google' }, false],
    [{ storeId: 'other-provider' }, false],
    [{ environment: 'Sandbox' }, false],
    [{ environment: undefined }, false],
  ]) {
    const grants = [];
    const flow = runInNewContext(`${snippet}; flow`, {
      createPurchaseFlow: (options) => options,
      myVerifier: { verify: async () => ({ ...valid, ...changes }) },
      wallet: { creditOnce: async (...args) => grants.push(args) },
      CONSUMABLE_IDS: ['premium'],
    });
    const result = flow.confirmWithBackend(purchase, { isConsumable: true });
    if (accepted) {
      assert.equal((await result).status, 'entitled');
      assert.deepEqual(grants, [['tx-1', 'premium']]);
    } else {
      await assert.rejects(result, /evidence does not match/);
      assert.deepEqual(grants, []);
    }
  }
});

test('raw IAPKit sample binds its verdict to the requested store and environment', async () => {
  const source = await readFile(
    new URL('../src/pages/docs/features/validation.tsx', import.meta.url),
    'utf8'
  );
  const snippet = [
    ...source.matchAll(
      /<CodeBlock language="typescript">\{`([\s\S]*?)`\}<\/CodeBlock>/g
    ),
  ].find(([, code]) => code.includes('const verifyWithIapkit ='))?.[1];
  assert.ok(snippet, 'the published raw verification sample exists');
  const { code } = await transformWithEsbuild(snippet, 'verification.ts', {
    loader: 'ts',
    format: 'cjs',
  });
  const purchase = {
    productId: 'coins',
    store: 'amazon',
    storeId: 'amazon',
    purchaseToken: 'fixture',
  };
  const valid = {
    productId: 'coins',
    store: 'amazon',
    storeId: 'amazon',
    environment: 'Sandbox',
    isValid: true,
  };
  for (const [changes, accepted] of [
    [{}, true],
    [{ store: 'google', storeId: 'play' }, false],
    [{ storeId: 'another-provider' }, false],
    [{ store: undefined }, false],
    [{ productId: undefined }, false],
    [{ productId: 'cheap' }, false],
    [{ environment: 'Production' }, false],
    [{ environment: undefined }, false],
    [{ isValid: false }, false],
  ]) {
    const errors = [];
    const api = {
      verifyPurchaseWithProvider: async () => ({
        iapkit: { ...valid, ...changes },
      }),
    };
    const sample = runInNewContext(`${code}; ({verifyWithIapkit})`, {
      exports: {},
      require: (name) => {
        assert.equal(name, 'expo-iap');
        return api;
      },
      process: {
        env: { EXPO_PUBLIC_AMAZON_EXPECTED_ENVIRONMENT: 'Sandbox' },
      },
      console: {
        log() {},
        error: (...args) => errors.push(args),
        warn: (...args) => errors.push(args),
      },
    });
    assert.equal(await sample.verifyWithIapkit(purchase), accepted);
    assert.equal(errors.length, accepted ? 0 : 1);
  }
});

test('raw IAPKit sample verifies an Amazon term under its parent SKU', async () => {
  const source = await readFile(
    new URL('../src/pages/docs/features/validation.tsx', import.meta.url),
    'utf8'
  );
  const snippet = [
    ...source.matchAll(
      /<CodeBlock language="typescript">\{`([\s\S]*?)`\}<\/CodeBlock>/g
    ),
  ].find(([, code]) => code.includes('const verifyWithIapkit ='))?.[1];
  const { code } = await transformWithEsbuild(snippet, 'verification.ts', {
    loader: 'ts',
    format: 'cjs',
  });
  const purchase = {
    productId: 'premium_monthly_term',
    store: 'amazon',
    storeId: 'amazon',
    purchaseToken: 'fixture',
  };
  for (const [verifiedProductId, accepted] of [
    ['premium', true],
    ['premium_monthly_term', false],
  ]) {
    const requests = [];
    const api = {
      verifyPurchaseWithProvider: async (props) => {
        requests.push(props);
        return {
          iapkit: {
            productId: verifiedProductId,
            store: 'amazon',
            storeId: 'amazon',
            environment: 'Production',
            isValid: true,
          },
        };
      },
    };
    const sample = runInNewContext(`${code}; ({verifyWithIapkit})`, {
      exports: {},
      require: () => api,
      process: { env: {} },
      console: { log() {}, error() {}, warn() {} },
    });
    assert.equal(await sample.verifyWithIapkit(purchase), accepted);
    assert.equal(requests[0].iapkit.amazon.expectedProductId, 'premium');
  }
});

test('webhook receiver helper matches the signature vectors', async () => {
  const source = await readFile(
    new URL('../src/pages/protocols/commerce/webhooks.tsx', import.meta.url),
    'utf8'
  );
  const snippet = source.match(
    /<CodeBlock language="typescript">\{`(import \{ Buffer \}[\s\S]*?)`\}<\/CodeBlock>/
  )?.[1];
  assert.ok(snippet, 'the published receiver helper exists');
  // Undo the template-literal escapes the page source needs.
  const published = snippet
    .replace(/\\`/g, '`')
    .replace(/\\\$/g, '$')
    .replace(/\\\\/g, '\\');
  const { code } = await transformWithEsbuild(published, 'receiver.ts', {
    loader: 'ts',
    format: 'cjs',
  });
  const vectors = JSON.parse(
    await readFile(
      new URL(
        '../../../specs/commerce-protocol/vectors/signatures.json',
        import.meta.url
      ),
      'utf8'
    )
  );
  const modules = {
    'node:buffer': await import('node:buffer'),
    'node:crypto': await import('node:crypto'),
  };
  const verify = (
    vector,
    signature,
    nowSeconds,
    timestamp,
    secrets = [vector.secret]
  ) => {
    const verifySignature = runInNewContext(`${code}; verifySignature`, {
      exports: {},
      module: { exports: {} },
      require: (name) => modules[name],
      Date: { now: () => nowSeconds * 1000 },
    });
    const request = new Request('https://receiver.example/events', {
      method: 'POST',
      body: vector.body,
      headers: {
        'openiap-timestamp': timestamp ?? String(vector.timestamp),
        'openiap-signature': signature,
      },
    });
    return verifySignature(request, secrets);
  };

  for (const vector of vectors.cases) {
    assert.equal(
      await verify(
        vector,
        vector.presentedHeader ?? vector.expected,
        vector.timestamp
      ),
      vector.body,
      vector.name
    );
  }
  for (const vector of vectors.rejections) {
    assert.equal(
      await verify(
        vector,
        vector.presentedSignature,
        vector.receiverNow ?? vector.timestamp
      ),
      null,
      vector.name
    );
  }
  // A receiver holding both secrets during rotation, or only the old one.
  const rotation = vectors.cases.find(
    (vector) => vector.name === 'during-rotation'
  );
  for (const secrets of [
    ['whsec_not-this-one', rotation.secret],
    [rotation.previousSecret],
  ]) {
    assert.equal(
      await verify(
        rotation,
        rotation.presentedHeader,
        rotation.timestamp,
        undefined,
        secrets
      ),
      rotation.body
    );
  }
  const [first] = vectors.cases;
  assert.equal(
    await verify(first, first.expected, first.timestamp, undefined, [
      'whsec_not-this-one',
    ]),
    null
  );
  for (const timestamp of [
    `+${first.timestamp}`,
    `${first.timestamp}, ${first.timestamp}`,
  ]) {
    assert.equal(
      await verify(first, first.expected, first.timestamp, timestamp),
      null,
      timestamp
    );
  }
});

test('From your app evidence table matches the protocol schema', async () => {
  const source = await readFile(
    new URL('../src/pages/protocols/commerce/client.tsx', import.meta.url),
    'utf8'
  );
  const rows = source.slice(
    source.indexOf('const EVIDENCE_ROWS'),
    source.indexOf('function CommerceClient')
  );
  const documented = {};
  for (const [, store, member] of rows.matchAll(
    /<code>(apple|google|amazon|horizon|stripe|paddle|microsoft)\.(\w+)<\/code>/g
  )) {
    (documented[store] ??= []).push(member);
  }
  const schema = JSON.parse(
    await readFile(
      new URL(
        '../../../specs/commerce-protocol/generated/schemas/operations.schema.json',
        import.meta.url
      ),
      'utf8'
    )
  );
  const published = {};
  for (const [name, definition] of Object.entries(schema.$defs)) {
    const store = /^(\w+)Evidence$/.exec(name)?.[1]?.toLowerCase();
    if (store) published[store] = Object.keys(definition.properties);
  }
  assert.deepEqual(
    Object.fromEntries(
      Object.entries(documented).map(([store, members]) => [
        store,
        members.sort(),
      ])
    ),
    Object.fromEntries(
      Object.entries(published).map(([store, members]) => [
        store,
        members.sort(),
      ])
    )
  );
});
