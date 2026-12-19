import {
  getNamedType,
  isEnumType,
  isInputObjectType,
  isListType,
  isNonNullType,
  isObjectType,
  isScalarType,
  isUnionType,
  valueFromAST,
  type GraphQLInputObjectType,
  type GraphQLObjectType,
  type GraphQLType,
  type GraphQLUnionType,
} from "graphql";
import { CUSTOM_INPUT_CONTRACTS } from "../../custom-input-contracts.js";
import { parseSchema } from "../core/parser.js";
import { LEGACY_STORE_IDS } from "../core/store-ids.js";
import { toKebabCase } from "../core/utils.js";

export type Json =
  | string
  | number
  | boolean
  | null
  | Json[]
  | { [key: string]: Json };

export interface WireCase {
  name: string;
  /** GraphQL type the value is decoded as. */
  type: string;
  kind: "object" | "input" | "union";
  input: Json;
  /** The re-encoded value: the input plus the SDL defaults of omitted keys. */
  expected: Json;
}

type Composite = GraphQLObjectType | GraphQLInputObjectType;

const SCALAR_SAMPLES: Record<string, Json> = {
  Boolean: true,
  Float: 2.5,
  ID: "sample-id",
  Int: 3,
};

// Types whose generated shape is not a plain JSON round trip: the generators
// collapse VoidResult and `# => Union` wrappers into the operation signature,
// and each language shapes the custom inputs its own way.
const EXCLUDED = new Set<string>([
  "Query",
  "Mutation",
  "Subscription",
  "VoidResult",
  ...Object.keys(CUSTOM_INPUT_CONTRACTS),
]);

// A union may list another union (ProductOrSubscription); a value is always a leaf member.
const leafMembers = (union: GraphQLUnionType): GraphQLObjectType[] =>
  union
    .getTypes()
    .flatMap((member) =>
      isUnionType(member) ? leafMembers(member) : [member],
    );

const storeIdFor = (store: Json): string =>
  Object.entries(LEGACY_STORE_IDS).find(
    ([name]) => toKebabCase(name) === store,
  )?.[1] ?? "community_store";

/**
 * Round-trip cases for every object, input, and union in the schema, built from
 * the SDL alone so they share nothing with the generators' IR.
 */
export function wireCases(): WireCase[] {
  const { markers, schema } = parseSchema();

  // `variant` picks the enum value and union member, so a type is sampled once
  // per value of its widest enum or union field.
  const value = (
    type: GraphQLType,
    variant: number,
    path: string[],
    full: boolean,
    label: string,
  ): Json => {
    if (isNonNullType(type))
      return value(type.ofType, variant, path, full, label);
    if (isListType(type)) {
      const element = getNamedType(type);
      return isUnionType(element)
        ? leafMembers(element).map((member) =>
            tagged(member, variant, path, full),
          )
        : [value(type.ofType, variant, path, full, label)];
    }
    if (isScalarType(type)) return SCALAR_SAMPLES[type.name] ?? label;
    if (isEnumType(type)) {
      const values = type.getValues();
      return toKebabCase(values[variant % values.length].name);
    }
    if (isUnionType(type)) {
      const members = leafMembers(type);
      return tagged(members[variant % members.length], variant, path, full);
    }
    if (isObjectType(type) || isInputObjectType(type))
      return sample(type, variant, path, full);
    throw new Error(`No wire sample for ${type}`);
  };

  const tagged = (
    member: GraphQLObjectType,
    variant: number,
    path: string[],
    full: boolean,
  ): Json => ({
    __typename: member.name,
    ...sample(member, variant, path, full),
  });

  // `full` fills every field; otherwise only the required ones. A type already
  // on the path is left out, which a nullable field allows.
  const sample = (
    type: Composite,
    variant: number,
    path: string[],
    full: boolean,
  ): { [key: string]: Json } => {
    const result: { [key: string]: Json } = {};
    for (const field of Object.values(type.getFields())) {
      const required = isNonNullType(field.type);
      if (!required && !full) continue;
      const fieldType: GraphQLType = field.type;
      if (path.includes(getNamedType(fieldType).name)) {
        if (required)
          throw new Error(`${type.name}.${field.name} is a required cycle`);
        continue;
      }
      result[field.name] = value(
        field.type,
        variant,
        [...path, type.name],
        full,
        `${type.name}.${field.name}`,
      );
    }
    // Decoders reject a storeId that disagrees with the frozen store enum.
    if ("store" in result && "storeId" in result)
      result.storeId = storeIdFor(result.store);
    return result;
  };

  const variantCount = (type: Composite): number =>
    Math.max(
      1,
      ...Object.values(type.getFields()).map((field) => {
        const named = getNamedType(field.type);
        if (isEnumType(named)) return named.getValues().length;
        return isUnionType(named) ? leafMembers(named).length : 1;
      }),
    );

  const withDefaults = (
    type: Composite,
    input: { [key: string]: Json },
  ): Json => {
    if (!isInputObjectType(type)) return input;
    const result = { ...input };
    for (const field of Object.values(type.getFields())) {
      const literal = field.astNode?.defaultValue;
      if (field.name in result || !literal) continue;
      const fallback = valueFromAST(literal, field.type) as Json;
      result[field.name] = isEnumType(getNamedType(field.type))
        ? Array.isArray(fallback)
          ? fallback.map((entry) => toKebabCase(String(entry)))
          : toKebabCase(String(fallback))
        : fallback;
    }
    return result;
  };

  const cases: WireCase[] = [];
  for (const type of Object.values(schema.getTypeMap())) {
    if (
      type.name.startsWith("__") ||
      EXCLUDED.has(type.name) ||
      markers.unionWrappers.has(type.name)
    )
      continue;
    if (isUnionType(type)) {
      leafMembers(type).forEach((member, variant) => {
        const input = tagged(member, variant, [], true);
        cases.push({
          name: `${type.name} as ${member.name}`,
          type: type.name,
          kind: "union",
          input,
          expected: input,
        });
      });
    } else if (isObjectType(type) || isInputObjectType(type)) {
      const kind = isInputObjectType(type) ? "input" : "object";
      for (let variant = 0; variant < variantCount(type); variant += 1) {
        const input = sample(type, variant, [], true);
        cases.push({
          name: `${type.name} full ${variant}`,
          type: type.name,
          kind,
          input,
          expected: input,
        });
      }
      const required = sample(type, 0, [], false);
      cases.push({
        name: `${type.name} required only`,
        type: type.name,
        kind,
        input: required,
        expected: withDefaults(type, required),
      });
    }
  }
  return cases;
}
