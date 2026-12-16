import { describe, expect, it } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";

import { createIapKitMcpServer } from "../src/mcp";
import {
  TOOL_OPERATIONS,
  toolAnnotations,
  toolEffect,
  type ToolName,
} from "../src/operations";
import { VIEW_MIME_TYPE, VIEW_SCRIPT, VIEW_URI } from "../src/views";

async function connect(): Promise<{
  client: Client;
  close: () => Promise<void>;
}> {
  const server = createIapKitMcpServer({ kitBaseUrl: "https://kit.test" });
  const client = new Client({ name: "test", version: "1" });
  const [serverTransport, clientTransport] =
    InMemoryTransport.createLinkedPair();
  await server.connect(serverTransport);
  await client.connect(clientTransport);
  return {
    client,
    close: async () => {
      await client.close();
      await server.close();
    },
  };
}

describe("tool operations", () => {
  it("maps every tool to openiap CLI commands and takes its hints from them", async () => {
    const { client, close } = await connect();
    try {
      const { tools } = await client.listTools();
      const names = tools.map((tool) => tool.name.replace(/^iapkit_/, ""));
      expect(names.sort()).toEqual(Object.keys(TOOL_OPERATIONS).sort());
      for (const tool of tools) {
        const name = tool.name.replace(/^iapkit_/, "") as ToolName;
        expect(tool.annotations).toEqual(
          toolAnnotations(TOOL_OPERATIONS[name]),
        );
      }
    } finally {
      await close();
    }
  });

  it("uses the strongest effect among a tool's commands", () => {
    expect(toolEffect({ cli: ["products list"] })).toBe("read");
    expect(toolEffect({ cli: ["products list", "products state"] })).toBe(
      "destructive",
    );
    expect(() => toolEffect({ cli: ["products teleport"] })).toThrow(
      "Unknown openiap CLI command",
    );
    expect(toolAnnotations({ cli: ["webhooks resend"] })).toMatchObject({
      readOnlyHint: false,
      destructiveHint: true,
    });
  });
});

describe("MCP Apps view", () => {
  it("serves one HTML view and points only the view tools at it", async () => {
    const { client, close } = await connect();
    try {
      const { resources } = await client.listResources();
      expect(resources).toContainEqual(
        expect.objectContaining({ uri: VIEW_URI, mimeType: VIEW_MIME_TYPE }),
      );
      const { contents } = await client.readResource({ uri: VIEW_URI });
      expect(contents[0]).toMatchObject({ mimeType: VIEW_MIME_TYPE });
      expect(String(contents[0].text)).toContain("ui/initialize");

      const { tools } = await client.listTools();
      const withView = tools
        .filter((tool) => tool._meta?.ui !== undefined)
        .map((tool) => tool.name)
        .sort();
      expect(withView).toEqual([
        "iapkit_list_deliveries",
        "iapkit_list_products",
        "iapkit_list_purchase_issues",
        "iapkit_revenue_analytics",
        "iapkit_user_timeline",
      ]);
      for (const name of withView) {
        // Hosts may hand a view's arguments to the page, so it takes no key.
        const tool = tools.find((candidate) => candidate.name === name);
        expect(tool?.inputSchema.properties).not.toHaveProperty("apiKey");
        const meta = tool?._meta;
        expect(meta).toEqual({
          ui: { resourceUri: VIEW_URI },
          "ui/resourceUri": VIEW_URI,
        });
      }
    } finally {
      await close();
    }
  });

  it("ships a script that parses and never writes kit data as markup", () => {
    expect(() => new Function(VIEW_SCRIPT)).not.toThrow();
    expect(VIEW_SCRIPT).not.toMatch(/innerHTML|outerHTML|insertAdjacentHTML/);
    // Buttons only call tools the server registers.
    const called = [...VIEW_SCRIPT.matchAll(/"iapkit_([a-z_]+)"/g)].map(
      (match) => match[1],
    );
    expect(called.length).toBeGreaterThan(0);
    for (const name of called) expect(TOOL_OPERATIONS).toHaveProperty(name);
  });
});
