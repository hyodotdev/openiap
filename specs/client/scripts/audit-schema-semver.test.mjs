import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  classifySchemaChange,
  isMajorProtocolUpgrade,
  formatReport,
  parseSchemaFileNames,
  selectSchemaSnapshot,
} from './audit-schema-semver.mjs';
import { SCHEMA_FILE_NAMES } from '../schema-files.mjs';

const BASE = `
type Query {
  ping: String
  product(id: ID!): Product
}

type Product {
  id: ID!
  title: String!
}

enum ProductType {
  InApp
  Subs
}

input ProductRequest {
  skus: [String!]!
}
`;

test('identical schemas classify as clean', () => {
  const result = classifySchemaChange(BASE, BASE);
  assert.equal(result.breaking.length, 0);
  assert.equal(result.dangerous.length, 0);
  assert.deepEqual(result.addedTypes, []);
  assert.match(
    formatReport('base', result),
    /clean — no schema surface change/,
  );
});

test('removed field is breaking', () => {
  const head = BASE.replace('  title: String!\n', '');
  const result = classifySchemaChange(BASE, head);
  assert.equal(result.breaking.length, 1);
  assert.equal(result.breaking[0].type, 'FIELD_REMOVED');
});

test('removed enum value is breaking', () => {
  const head = BASE.replace('  Subs\n', '');
  const result = classifySchemaChange(BASE, head);
  assert.equal(result.breaking.length, 1);
  assert.equal(result.breaking[0].type, 'VALUE_REMOVED_FROM_ENUM');
});

test('changed field type is breaking', () => {
  const head = BASE.replace('ping: String', 'ping: Int');
  const result = classifySchemaChange(BASE, head);
  assert.equal(result.breaking.length, 1);
  assert.equal(result.breaking[0].type, 'FIELD_CHANGED_KIND');
});

test('new required input field is breaking', () => {
  const head = BASE.replace(
    '  skus: [String!]!\n',
    '  skus: [String!]!\n  storefront: String!\n',
  );
  const result = classifySchemaChange(BASE, head);
  assert.equal(result.breaking.length, 1);
  assert.equal(result.breaking[0].type, 'REQUIRED_INPUT_FIELD_ADDED');
});

test('changed, added, and removed defaults on existing inputs and arguments are breaking', () => {
  const schema = (input, arg) => `
    type Query { products(limit: Int${arg}): String }
    input ProductRequest { type: ProductType${input} }
    enum ProductType { InApp All }
  `;
  for (const [before, after] of [
    [schema(' = InApp', ' = 1'), schema(' = All', ' = 2')],
    [schema('', ''), schema(' = null', ' = 2')],
    [schema(' = null', ' = 1'), schema('', '')],
  ]) {
    const result = classifySchemaChange(before, after);
    assert.deepEqual(result.breaking.map(({ type }) => type), [
      'DEFAULT_VALUE_CHANGED',
      'DEFAULT_VALUE_CHANGED',
    ]);
    assert.match(
      result.breaking.map(({ description }) => description).join(' '),
      /Query\.products\(limit:\).*ProductRequest\.type/,
    );
    assert.deepEqual(result.dangerous, []);
  }
});

test('equivalent object defaults remain compatible', () => {
  const schema = (value) => `
    type Query { products(request: ProductRequest = ${value}): String }
    input ProductRequest { count: Int, active: Boolean }
  `;
  assert.deepEqual(
    classifySchemaChange(
      schema('{count: 1, active: true}'),
      schema('{active: true, count: 1}'),
    ).breaking,
    [],
  );
});

test('added enum value is dangerous, not breaking', () => {
  const head = BASE.replace('  Subs\n', '  Subs\n  Bundle\n');
  const result = classifySchemaChange(BASE, head);
  assert.equal(result.breaking.length, 0);
  assert.equal(result.dangerous.length, 1);
  assert.equal(result.dangerous[0].type, 'VALUE_ADDED_TO_ENUM');
});

test('added optional field and type are additive only', () => {
  const head = `${BASE}
type Receipt {
  token: String!
}
`.replace('  ping: String\n', '  ping: String\n  receipt: Receipt\n');
  const result = classifySchemaChange(BASE, head);
  assert.equal(result.breaking.length, 0);
  assert.equal(result.dangerous.length, 0);
  assert.deepEqual(result.addedTypes, ['Receipt']);
});

test('report lists each change with its class', () => {
  const head = BASE.replace('  title: String!\n', '').replace(
    '  Subs\n',
    '  Subs\n  Bundle\n',
  );
  const report = formatReport('origin/main', classifySchemaChange(BASE, head));
  assert.match(report, /breaking: 1 · dangerous: 1/);
  assert.match(report, /BREAKING {2}FIELD_REMOVED/);
  assert.match(report, /dangerous VALUE_ADDED_TO_ENUM/);
});

test('swapping a root operation type is breaking even when both types remain', () => {
  const base = `schema { query: Query }
type Query { ping: String }
type NewQuery { ping: String }
`;
  const head = `schema { query: NewQuery }
type Query { ping: String }
type NewQuery { ping: String }
`;
  const result = classifySchemaChange(base, head);
  assert.equal(result.breaking.length, 1);
  assert.equal(result.breaking[0].type, 'ROOT_TYPE_CHANGED');
  assert.match(
    result.breaking[0].description,
    /query root changed from Query to NewQuery/,
  );
});

test('adding a root operation where none existed is additive, not breaking', () => {
  const base = `schema { query: Query }
type Query { ping: String }
`;
  const head = `schema { query: Query mutation: Mutation }
type Query { ping: String }
type Mutation { doIt: String }
`;
  const result = classifySchemaChange(base, head);
  assert.equal(result.breaking.length, 0);
  assert.ok(result.addedTypes.includes('Mutation'));
});

test('removing a root operation is breaking', () => {
  const base = `schema { query: Query mutation: Mutation }
type Query { ping: String }
type Mutation { doIt: String }
`;
  const head = `schema { query: Query }
type Query { ping: String }
type Mutation { doIt: String }
`;
  const result = classifySchemaChange(base, head);
  const roots = result.breaking.filter(
    (change) => change.type === 'ROOT_TYPE_CHANGED',
  );
  assert.equal(roots.length, 1);
  assert.match(
    roots[0].description,
    /mutation root changed from Mutation to none/,
  );
});

test('parses the schema inventory from a schema-files.mjs source snapshot', () => {
  const source = `export const SCHEMA_FILE_NAMES = Object.freeze([
  'schema.graphql',
  'type.graphql',
]);`;
  assert.deepEqual(parseSchemaFileNames(source), [
    'schema.graphql',
    'type.graphql',
  ]);
  assert.deepEqual(parseSchemaFileNames('no inventory here'), []);
});

test('compares a move against the prior canonical schema directory', () => {
  const files = new Map([
    [
      'packages/gql/schema-files.mjs',
      "export const SCHEMA_FILE_NAMES = Object.freeze(['schema.graphql']);",
    ],
    ['packages/gql/src/schema.graphql', 'schema {}'],
  ]);
  const snapshot = selectSchemaSnapshot((path) => {
    if (!files.has(path)) throw new Error('missing');
    return files.get(path);
  });

  assert.deepEqual(snapshot, {
    directory: 'packages/gql/src',
    names: ['schema.graphql'],
  });
});

test('falls back to the prior canonical directory for refs without an inventory', () => {
  const readFrom = (files) => (path) => {
    if (!files.has(path)) throw new Error('missing');
    return files.get(path);
  };

  assert.deepEqual(
    selectSchemaSnapshot(
      readFrom(new Map([['packages/gql/src/schema.graphql', 'schema {}']])),
    ),
    { directory: 'packages/gql/src', names: SCHEMA_FILE_NAMES },
  );
  assert.deepEqual(
    selectSchemaSnapshot(
      readFrom(new Map([['specs/client/schema/type.graphql', 'type Q']])),
    ),
    { directory: 'specs/client/schema', names: SCHEMA_FILE_NAMES },
  );
  // Client protocol 1.7.0 and older keep the SDL in src/.
  assert.deepEqual(
    selectSchemaSnapshot(
      readFrom(new Map([['specs/client/src/type.graphql', 'type Q']])),
    ),
    { directory: 'specs/client/src', names: SCHEMA_FILE_NAMES },
  );
  assert.deepEqual(selectSchemaSnapshot(readFrom(new Map())), {
    directory: 'specs/client/schema',
    names: SCHEMA_FILE_NAMES,
  });
});

test('breaking changes require a major protocol increase, including RC promotion', () => {
  for (const [base, head] of [['0.2.0-rc.1', '1.0.0'], ['1.9.0', '2.0.0-rc.1'], ['9007199254740992.0.0', '9007199254740993.0.0']]) {
    assert.equal(isMajorProtocolUpgrade(base, head), true);
  }
  for (const [base, head] of [
    ['0.2.0', '0.3.0'], ['1.0.0-rc.1', '1.0.0'], ['1.0.0', '1.1.0'],
    ['1.0.0', '1.0.1'], ['1.0.0', '1.0.0'], ['2.0.0', '1.0.0'],
  ]) {
    assert.equal(isMajorProtocolUpgrade(base, head), false);
  }
  for (const version of ['invalid', '01.0.0', '1.0', '1.0.0-01', '']) {
    assert.throws(() => isMajorProtocolUpgrade('0.2.0', version), /Invalid Client Protocol version/);
    assert.throws(() => isMajorProtocolUpgrade(version, '1.0.0'), /Invalid Client Protocol version/);
  }
});
