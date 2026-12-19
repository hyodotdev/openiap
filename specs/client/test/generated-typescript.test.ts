import { describe, expect, it } from "vitest";
import type { IRSchema, IRType } from "../codegen/core/types.js";
import { TypeScriptPlugin } from "../codegen/plugins/typescript.js";

const scalar = (name: string, nullable = false): IRType => ({
  kind: "scalar",
  name,
  nullable,
});

const schema: IRSchema = {
  enums: [],
  interfaces: [],
  objects: [
    {
      name: "Receipt",
      description: "Ends a comment */ early.",
      fields: [
        { name: "toString", type: scalar("String"), isOverride: false },
        {
          name: "tags",
          type: {
            kind: "list",
            nullable: true,
            elementType: scalar("String", true),
          },
          isOverride: false,
        },
      ],
      interfaces: [],
      unions: [],
      isResultUnion: false,
    },
    {
      name: "ReceiptArgs",
      fields: [{ name: "id", type: scalar("String"), isOverride: false }],
      interfaces: [],
      unions: [],
      isResultUnion: false,
    },
  ],
  inputs: [
    {
      name: "LookupArgs",
      fields: [{ name: "id", type: scalar("ID", true), isOverride: false }],
      hasRequiredFields: false,
      isCustomType: false,
    },
    {
      name: "PromotionalOfferJWSInputIOS",
      fields: [
        {
          name: "count",
          type: scalar("Int"),
          isOverride: false,
          defaultValue: 3,
        },
      ],
      hasRequiredFields: false,
      isCustomType: false,
    },
  ],
  unions: [],
  operations: [
    {
      kind: "Query",
      name: "Query",
      fields: [
        {
          name: "noArgs",
          args: [],
          returnType: scalar("Boolean"),
          resolvedReturnType: scalar("Boolean"),
        },
        {
          name: "oneArgIOS",
          args: [
            {
              name: "sku",
              description:
                "Product SKU.\n@deprecated Use skus instead. Scheduled for removal in client protocol 2.0.0.",
              type: scalar("String", true),
            },
          ],
          returnType: scalar("String", true),
          resolvedReturnType: scalar("String", true),
        },
        {
          name: "unwrapped",
          args: [],
          returnType: { kind: "object", name: "ReceiptArgs", nullable: false },
          resolvedReturnType: scalar("String"),
        },
        {
          name: "defaulted",
          args: [{ name: "limit", type: scalar("Int"), defaultValue: 10 }],
          returnType: scalar("Boolean"),
          resolvedReturnType: scalar("Boolean"),
        },
        {
          name: "twoArgs",
          args: [
            { name: "second", type: scalar("Int"), defaultValue: 2 },
            { name: "first", type: scalar("Int", true) },
          ],
          returnType: scalar("Boolean"),
          resolvedReturnType: scalar("Boolean"),
        },
      ],
    },
  ],
};

const output = new TypeScriptPlugin({ outputPath: "types.ts" }).generate(
  schema,
);

describe("generated TypeScript", () => {
  it("escapes a comment terminator inside a description", () => {
    expect(output).toContain("/** Ends a comment *\\/ early. */");
  });

  it("keeps nullable list elements and the published type name", () => {
    expect(output).toContain("  tags?: ((string | null)[] | null);");
    expect(output).toContain("export interface PromotionalOfferJwsInputIOS {");
  });

  it("lets an input field with a default be omitted without allowing null", () => {
    expect(output).toContain("  count?: number;");
  });

  it("derives each operation's Args type from its arguments", () => {
    expect(output).toContain(
      [
        "/** @deprecated Use skus instead. Scheduled for removal in client protocol 2.0.0. */",
        "export type QueryOneArgIosArgs = (string | null) | undefined;",
      ].join("\n"),
    );
    expect(output).toContain(
      [
        "export interface QueryTwoArgsArgs {",
        "  first?: (number | null);",
        "  second?: number;",
        "}",
      ].join("\n"),
    );
    expect(output).toContain(
      [
        "export type QueryArgsMap = {",
        "  defaulted: QueryDefaultedArgs;",
        "  noArgs: never;",
        "  oneArgIOS: QueryOneArgIosArgs;",
        "  twoArgs: QueryTwoArgsArgs | undefined;",
        "  unwrapped: never;",
        "};",
      ].join("\n"),
    );
    expect(output).toContain("  oneArgIOS?: Promise<(string | null)>;");
  });

  it("lets an argument with a default be omitted without allowing null", () => {
    expect(output).toContain(
      "export type QueryDefaultedArgs = number | undefined;",
    );
  });

  it("collapses a single-field Args wrapper to its field's type", () => {
    expect(output).toContain("export type ReceiptArgs = string;");
    expect(output).toContain(
      "export type LookupArgs = (string | null) | undefined;",
    );
  });

  it("types a field named like an Object.prototype member from the schema", () => {
    expect(output).toContain("  toString: string;");
  });

  it("prints the return type the IR resolved", () => {
    expect(output).toContain("  unwrapped: Promise<string>;");
  });

  it("stops when the purchase request's type enum loses a value", () => {
    const input = (name: string): IRType => ({
      kind: "input",
      name,
      nullable: true,
    });
    const requestPurchase: IRSchema = {
      ...schema,
      enums: [
        {
          name: "ProductQueryType",
          values: [{ name: "InApp", rawValue: "in-app", legacyAliases: [] }],
          isErrorCode: false,
        },
      ],
      inputs: [
        {
          name: "RequestPurchaseProps",
          fields: [
            {
              name: "requestPurchase",
              type: input("RequestPurchasePropsByPlatforms"),
              isOverride: false,
            },
            {
              name: "requestSubscription",
              type: input("RequestSubscriptionPropsByPlatforms"),
              isOverride: false,
            },
            {
              name: "type",
              type: { kind: "enum", name: "ProductQueryType", nullable: true },
              isOverride: false,
            },
          ],
          hasRequiredFields: false,
          isCustomType: true,
          customTypeKind: "RequestPurchaseProps",
        },
      ],
    };
    expect(() =>
      new TypeScriptPlugin({ outputPath: "types.ts" }).generate(
        requestPurchase,
      ),
    ).toThrow("RequestPurchaseProps needs ProductQueryType.Subs.");
  });
});
