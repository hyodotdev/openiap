import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildSchema } from "graphql";
import { afterAll, describe, expect, it } from "vitest";
import {
  wireCases,
  type Json,
  type WireCase,
} from "../codegen/fixtures/wire-cases.js";

const cases = wireCases();
const byName = Object.fromEntries(cases.map((entry) => [entry.name, entry]));

const generatedDir = fileURLToPath(new URL("../generated/", import.meta.url));
const workDir = mkdtempSync(join(tmpdir(), "openiap-wire-"));
afterAll(() => rmSync(workDir, { recursive: true, force: true }));

const has = (command: string, args: string[], output = ""): boolean => {
  const result = spawnSync(command, args, { encoding: "utf8" });
  return result.status === 0 && result.stdout.includes(output);
};

const run = (
  command: string,
  args: string[],
  stdin?: string,
  cwd = workDir,
): string => {
  const result = spawnSync(command, args, {
    cwd,
    encoding: "utf8",
    input: stdin,
    maxBuffer: 1 << 26,
    timeout: 240_000,
  });
  if (result.status !== 0) {
    throw new Error(
      `${command} ${args.join(" ")} failed:\n${result.stdout}\n${result.stderr}`,
    );
  }
  return result.stdout;
};

// A harness reads `[{name, type, input}]`, where `input` is JSON text, decodes
// each input as the generated `type`, and answers `{name: text}` with the
// re-encoded JSON, or "!" and the error when the decoder rejects the input.
type Harness = (requests: string) => string;

const dispatch = (types: string[], row: (type: string) => string): string =>
  types.map(row).join("\n");

type Handles = (entry: WireCase) => boolean;
const everyCase: Handles = () => true;
// Dart builds RequestPurchaseProps in code and has no decoder for it.
const dartCases: Handles = (entry) => entry.type !== "RequestPurchaseProps";
// GDScript has no union classes; a union-typed field keeps the dictionary it received.
const gdscriptCases: Handles = (entry) => entry.kind !== "union";

const typesOf = (handles: Handles): string[] => [
  ...new Set(cases.filter(handles).map((entry) => entry.type)),
];
const allTypes = typesOf(everyCase);

const swift: Harness = (() => {
  let binary: string | null = null;
  return (requests) => {
    if (!binary) {
      writeFileSync(
        join(workDir, "main.swift"),
        String.raw`import Foundation

struct Request: Decodable {
    let name: String
    let type: String
    let input: String
}

func reencode<T: Codable>(_ type: T.Type, _ input: Data) throws -> Data {
    try JSONEncoder().encode(JSONDecoder().decode(type, from: input))
}

func roundTrip(_ type: String, _ input: Data) throws -> Data {
    switch type {
${dispatch(allTypes, (type) => `    case "${type}": return try reencode(${type}.self, input)`)}
    default: fatalError("No dispatch for \(type)")
    }
}

let requests = try JSONDecoder().decode([Request].self, from: FileHandle.standardInput.readDataToEndOfFile())
var results: [String: String] = [:]
for request in requests {
    do {
        results[request.name] = String(decoding: try roundTrip(request.type, Data(request.input.utf8)), as: UTF8.self)
    } catch {
        results[request.name] = "!\(error)"
    }
}
FileHandle.standardOutput.write(try JSONEncoder().encode(results))
`,
      );
      binary = join(workDir, "swift-wire");
      run("swiftc", [
        join(generatedDir, "Types.swift"),
        join(workDir, "main.swift"),
        "-o",
        binary,
      ]);
    }
    return run(binary, [], requests);
  };
})();

// The source file, not a platform copy: it is what the npm package exports.
const kotlin: Harness = (() => {
  let jar: string | null = null;
  return (requests) => {
    if (!jar) {
      writeFileSync(
        join(workDir, "Main.kt"),
        String.raw`// Reads the JSON the harnesses exchange, which is compact.
class JsonReader(private val text: String) {
    private var at = 0

    fun value(): Any? = when (text[at]) {
        '{' -> buildMap { members('}') { val key = string(); at++; put(key, value()) } }
        '[' -> buildList { members(']') { add(value()) } }
        '"' -> string()
        't' -> true.also { at += 4 }
        'f' -> false.also { at += 5 }
        'n' -> null.also { at += 4 }
        else -> number()
    }

    private fun members(close: Char, member: () -> Unit) {
        at++
        while (text[at] != close) {
            member()
            if (text[at] == ',') at++
        }
        at++
    }

    private fun string(): String = buildString {
        at++
        while (text[at] != '"') {
            if (text[at] != '\\') {
                append(text[at++])
            } else if (text[at + 1] == 'u') {
                append(text.substring(at + 2, at + 6).toInt(16).toChar())
                at += 6
            } else {
                append(ESCAPES[text[at + 1]] ?: text[at + 1])
                at += 2
            }
        }
        at++
    }

    private fun number(): Number {
        val start = at
        while (text[at] in "+-.0123456789eE") at++
        val digits = text.substring(start, at)
        return digits.toIntOrNull() ?: digits.toLongOrNull() ?: digits.toDouble()
    }
}

val ESCAPES = mapOf('n' to '\n', 't' to '\t', 'r' to '\r', 'b' to '\b', 'f' to '\u000C')

fun quote(text: String): String = buildString {
    append('"')
    for (char in text) {
        when {
            char == '"' || char == '\\' -> append('\\').append(char)
            char < ' ' -> append("\\u%04x".format(char.code))
            else -> append(char)
        }
    }
    append('"')
}

fun encode(value: Any?): String = when (value) {
    null -> "null"
    is String -> quote(value)
    is Map<*, *> -> value.entries.joinToString(",", "{", "}") { encode(it.key) + ":" + encode(it.value) }
    is List<*> -> value.joinToString(",", "[", "]", transform = ::encode)
    // A whole Double prints as 1.7E12, which is still JSON but harder to compare.
    is Double -> if (value % 1.0 == 0.0) value.toLong().toString() else value.toString()
    else -> value.toString()
}

fun roundTrip(type: String, json: Map<String, Any?>): Map<String, Any?>? = when (type) {
${dispatch(allTypes, (type) => `    "${type}" -> ${type}.fromJson(json)?.toJson()`)}
    else -> error("No dispatch for $type")
}

@Suppress("UNCHECKED_CAST")
fun main() {
    val requests = JsonReader(readln()).value() as List<Map<String, String>>
    val results = requests.associate { request ->
        request.getValue("name") to try {
            encode(roundTrip(request.getValue("type"), JsonReader(request.getValue("input")).value() as Map<String, Any?>))
        } catch (error: Exception) {
            "!$error"
        }
    }
    print(encode(results))
}
`,
      );
      jar = join(workDir, "kotlin-wire.jar");
      run("kotlinc", [
        join(generatedDir, "Types.kt"),
        join(workDir, "Main.kt"),
        "-nowarn",
        "-include-runtime",
        "-d",
        jar,
      ]);
    }
    return run("java", ["-jar", jar], requests);
  };
})();

const dart: Harness = (requests) => {
  copyFileSync(join(generatedDir, "types.dart"), join(workDir, "types.dart"));
  writeFileSync(
    join(workDir, "wire.dart"),
    String.raw`import 'dart:convert';
import 'dart:io';
import 'types.dart';

Object? roundTrip(String type, Map<String, dynamic> json) => switch (type) {
${dispatch(typesOf(dartCases), (type) => `      '${type}' => ${type}.fromJson(json).toJson(),`)}
      _ => throw ArgumentError('No dispatch for $type'),
    };

String attempt(Map<String, dynamic> request) {
  try {
    return jsonEncode(roundTrip(
      request['type'] as String,
      jsonDecode(request['input'] as String) as Map<String, dynamic>,
    ));
  } catch (error) {
    return '!$error';
  }
}

void main() {
  final requests = (jsonDecode(stdin.readLineSync()!) as List<dynamic>)
      .cast<Map<String, dynamic>>();
  stdout.write(jsonEncode({
    for (final request in requests) request['name'] as String: attempt(request),
  }));
}
`,
  );
  return run("dart", ["wire.dart"], requests);
};

const csharp: Harness = (() => {
  let built = false;
  const projectDir = join(workDir, "csharp");
  return (requests) => {
    if (!built) {
      mkdirSync(projectDir, { recursive: true });
      copyFileSync(
        join(generatedDir, "Types.cs"),
        join(projectDir, "Types.cs"),
      );
      writeFileSync(
        join(projectDir, "Wire.csproj"),
        `<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <OutputType>Exe</OutputType>
    <TargetFramework>net10.0</TargetFramework>
    <ImplicitUsings>enable</ImplicitUsings>
    <Nullable>enable</Nullable>
    <LangVersion>12.0</LangVersion>
  </PropertyGroup>
</Project>
`,
      );
      // Same serializer options as OpenIap.Maui's JsonOptions.Default.
      writeFileSync(
        join(projectDir, "Program.cs"),
        String.raw`using System.Text.Json;
using System.Text.Json.Serialization;
using OpenIap;

var options = new JsonSerializerOptions
{
    PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
    DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull,
    AllowOutOfOrderMetadataProperties = true,
};

string Reencode<T>(string json) =>
    JsonSerializer.Serialize(JsonSerializer.Deserialize<T>(json, options), options);

string RoundTrip(string type, string json) => type switch
{
${dispatch(allTypes, (type) => `    "${type}" => Reencode<${type}>(json),`)}
    _ => throw new ArgumentException("No dispatch for " + type),
};

var results = new Dictionary<string, string>();
foreach (var request in JsonSerializer.Deserialize<List<Request>>(Console.In.ReadToEnd(), options)!)
{
    try
    {
        results[request.Name] = RoundTrip(request.Type, request.Input);
    }
    catch (Exception error)
    {
        results[request.Name] = "!" + error.Message;
    }
}
Console.Write(JsonSerializer.Serialize(results));

record Request(string Name, string Type, string Input);
`,
      );
      run(
        "dotnet",
        ["build", "-nologo", "-v", "q", "-o", join(projectDir, "out")],
        undefined,
        projectDir,
      );
      built = true;
    }
    return run("dotnet", [join(projectDir, "out", "Wire.dll")], requests);
  };
})();

const gdscript: Harness = (requests) => {
  const projectDir = join(workDir, "godot");
  mkdirSync(projectDir, { recursive: true });
  copyFileSync(join(generatedDir, "types.gd"), join(projectDir, "types.gd"));
  writeFileSync(join(projectDir, "project.godot"), "config_version=5\n");
  writeFileSync(join(projectDir, "requests.json"), requests);
  writeFileSync(
    join(projectDir, "wire.gd"),
    `extends SceneTree

const Types = preload("types.gd")


func _init() -> void:
	var results := {}
	for request in JSON.parse_string(FileAccess.get_file_as_string("res://requests.json")):
		var decoded = _decode(request["type"], _whole_numbers_as_int(JSON.parse_string(request["input"])))
		results[request["name"]] = JSON.stringify(decoded.to_dict()) if decoded != null else "!from_dict returned null"
	var file := FileAccess.open("res://results.json", FileAccess.WRITE)
	file.store_string(JSON.stringify(results))
	file.close()
	quit()


func _decode(type: String, data: Dictionary) -> Variant:
	match type:
${dispatch(typesOf(gdscriptCases), (type) => `\t\t"${type}": return Types.${type}.from_dict(data)`)}
	return null


# JSON.parse_string reads every number as float; a native bridge passes int.
func _whole_numbers_as_int(value: Variant) -> Variant:
	if value is Dictionary:
		var converted := {}
		for key in value:
			converted[key] = _whole_numbers_as_int(value[key])
		return converted
	if value is Array:
		return value.map(_whole_numbers_as_int)
	if value is float and value == floorf(value):
		return int(value)
	return value
`,
  );
  rmSync(join(projectDir, "results.json"), { force: true });
  run("godot", ["--headless", "--path", projectDir, "--script", "wire.gd"]);
  return readFileSync(join(projectDir, "results.json"), "utf8");
};

interface Language {
  name: string;
  harness: Harness;
  present: boolean;
  handles: Handles;
}
const languages: Language[] = [
  {
    name: "Swift",
    harness: swift,
    present: has("swiftc", ["--version"]),
    handles: everyCase,
  },
  {
    name: "Kotlin",
    harness: kotlin,
    present: has("kotlinc", ["-version"]) && has("java", ["-version"]),
    handles: everyCase,
  },
  {
    name: "Dart",
    harness: dart,
    present: has("dart", ["--version"]),
    handles: dartCases,
  },
  {
    name: "C#",
    harness: csharp,
    present: has("dotnet", ["--list-sdks"], "10."),
    handles: everyCase,
  },
  {
    name: "GDScript",
    harness: gdscript,
    present: has("godot", ["--version"]),
    handles: gdscriptCases,
  },
];
const available = languages.filter(({ present }) => present);

/** Runs `inputs` (case name → JSON text) and returns the raw output per case. */
const roundTrip = (
  { harness, name: language }: Language,
  inputs: Record<string, string>,
): Record<string, string> => {
  const outputs: Record<string, string> = JSON.parse(
    harness(
      JSON.stringify(
        Object.entries(inputs).map(([name, input]) => ({
          name,
          type: byName[name].type,
          input,
        })),
      ),
    ),
  );
  // A harness that drops a case must fail, not shrink the comparison.
  expect(Object.keys(outputs).sort(), `${language} answered`).toEqual(
    Object.keys(inputs).sort(),
  );
  return outputs;
};

const inputsFor = ({ handles }: Language): Record<string, string> =>
  Object.fromEntries(
    cases
      .filter(handles)
      .map((entry) => [entry.name, JSON.stringify(entry.input)]),
  );

// Reduces an output to what the contract requires. Where the expected value
// has no such key, null and [] mean absent (Dart writes null, GDScript writes
// [] for a missing list) and `__typename` is ignored: Dart and Kotlin also tag
// objects outside a union.
const comparable = (actual: Json, expected: Json | undefined): Json => {
  if (Array.isArray(actual)) {
    return actual.map((entry, index) =>
      comparable(entry, Array.isArray(expected) ? expected[index] : undefined),
    );
  }
  if (actual === null || typeof actual !== "object") return actual;
  const shape =
    expected !== null &&
    typeof expected === "object" &&
    !Array.isArray(expected)
      ? expected
      : {};
  return Object.fromEntries(
    Object.entries(actual)
      .filter(
        ([key, entry]) =>
          key in shape ||
          (entry !== null &&
            !(Array.isArray(entry) && entry.length === 0) &&
            key !== "__typename"),
      )
      .map(([key, entry]) => [key, comparable(entry, shape[key])]),
  );
};

const expectContract = (outputs: Record<string, string>, label: string) => {
  const names = Object.keys(outputs);
  expect(
    Object.fromEntries(
      names.map((name) => [
        name,
        outputs[name].startsWith("!")
          ? outputs[name]
          : comparable(JSON.parse(outputs[name]), byName[name].expected),
      ]),
    ),
    label,
  ).toEqual(
    Object.fromEntries(names.map((name) => [name, byName[name].expected])),
  );
};

describe("generated wire contract across languages", () => {
  it("keeps what the expected value names and drops absence placeholders", () => {
    expect(
      comparable(
        { kept: [], dropped: [], gone: null, __typename: "Tag", extra: 1 },
        { kept: [] },
      ),
    ).toEqual({ kept: [], extra: 1 });
  });

  it("ends a recursive list empty", () => {
    const schema = buildSchema(
      "type Query { node: Node } type Node { id: ID!, children: [Node!]!, parent: Node }",
    );
    const full = wireCases({
      schema,
      markers: { unionWrappers: new Set() },
    }).find((entry) => entry.name === "Node full 0");
    const leaf = { id: "sample-id", children: [] };
    expect(full?.input).toEqual({
      id: "sample-id",
      children: [leaf],
      parent: leaf,
    });
  });

  it("ends a recursive list of a union empty", () => {
    const schema = buildSchema(
      "type Query { node: Node } type Node { children: [Tree!]! } union Tree = Node",
    );
    const full = wireCases({
      schema,
      markers: { unionWrappers: new Set() },
    }).find((entry) => entry.name === "Node full 0");
    expect(full?.input).toEqual({
      children: [{ __typename: "Node", children: [] }],
    });
  });

  it("derives defaults and union members from the SDL", () => {
    expect(byName["ProductRequest required only"].expected).toEqual({
      skus: ["ProductRequest.skus"],
      type: "in-app",
    });
    expect(byName["InAppMessageParamsAndroid required only"].expected).toEqual({
      categories: ["transactional"],
    });
    expect(byName["Purchase as PurchaseIOS"].input).toMatchObject({
      __typename: "PurchaseIOS",
    });
  });

  // Only the CI job that installs every toolchain sets this; release jobs do not.
  it.runIf(process.env.OPENIAP_WIRE_TOOLCHAINS === "required")(
    "runs every language toolchain in CI",
    () => {
      expect(available.map(({ name }) => name)).toEqual(
        languages.map(({ name }) => name),
      );
    },
  );

  for (const language of languages) {
    it.skipIf(!language.present)(
      `${language.name} decodes and re-encodes every schema type`,
      () => {
        const inputs = inputsFor(language);
        expect(Object.keys(inputs).length).toBeGreaterThan(0);
        expectContract(roundTrip(language, inputs), language.name);
      },
      300_000,
    );
  }

  it.skipIf(available.length < 2)(
    "every language reads every other language’s output",
    () => {
      for (const producer of available) {
        const produced = roundTrip(producer, inputsFor(producer));
        for (const consumer of available) {
          const readable = Object.fromEntries(
            Object.entries(produced).filter(([name]) =>
              consumer.handles(byName[name]),
            ),
          );
          expectContract(
            roundTrip(consumer, readable),
            `${producer.name} → ${consumer.name}`,
          );
        }
      }
    },
    600_000,
  );
});
