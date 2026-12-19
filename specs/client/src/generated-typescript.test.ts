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
  ],
  inputs: [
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
          name: "twoArgs",
          args: [
            { name: "second", type: scalar("Int", true) },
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
        "  second?: (number | null);",
        "}",
      ].join("\n"),
    );
    expect(output).toContain(
      [
        "export type QueryArgsMap = {",
        "  noArgs: never;",
        "  oneArgIOS: QueryOneArgIosArgs;",
        "  twoArgs: QueryTwoArgsArgs | undefined;",
        "  unwrapped: never;",
        "};",
      ].join("\n"),
    );
    expect(output).toContain("  oneArgIOS?: Promise<(string | null)>;");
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
