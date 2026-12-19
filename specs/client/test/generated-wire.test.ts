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
import { afterAll, describe, expect, it } from "vitest";
import {
  wireCases,
  type Json,
  type WireCase,
} from "../codegen/fixtures/wire-cases.js";

const cases = wireCases();
const byName = Object.fromEntries(cases.map((entry) => [entry.name, entry]));

const generatedDir = new URL("../generated/", import.meta.url).pathname;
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

type Kind = WireCase["kind"];
const everyKind: Kind[] = ["object", "input", "union"];
// GDScript has no union classes; a union-typed field keeps the dictionary it received.
const gdscriptKinds: Kind[] = ["object", "input"];

const typesOf = (kinds: Kind[]): string[] => [
  ...new Set(
    cases
      .filter((entry) => kinds.includes(entry.kind))
      .map((entry) => entry.type),
  ),
];
const allTypes = typesOf(everyKind);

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
        String.raw`// Reads the JSON the harnesses exchange: compact, no exponents.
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
            if (text[at] == '\\') at++
            append(text[at++])
        }
        at++
    }

    private fun number(): Number {
        val start = at
        while (text[at] in "-.0123456789") at++
        val digits = text.substring(start, at)
        return if ('.' in digits) digits.toDouble() else digits.toInt()
    }
}

fun encode(value: Any?): String = when (value) {
    null -> "null"
    is String -> "\"" + value.replace("\\", "\\\\").replace("\"", "\\\"") + "\""
    is Map<*, *> -> value.entries.joinToString(",", "{", "}") { encode(it.key) + ":" + encode(it.value) }
    is List<*> -> value.joinToString(",", "[", "]", transform = ::encode)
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
${dispatch(allTypes, (type) => `      '${type}' => ${type}.fromJson(json).toJson(),`)}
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
${dispatch(typesOf(gdscriptKinds), (type) => `\t\t"${type}": return Types.${type}.from_dict(data)`)}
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
  kinds: Kind[];
}
const languages: Language[] = [
  {
    name: "Swift",
    harness: swift,
    present: has("swiftc", ["--version"]),
    kinds: everyKind,
  },
  {
    name: "Kotlin",
    harness: kotlin,
    present: has("kotlinc", ["-version"]) && has("java", ["-version"]),
    kinds: everyKind,
  },
  {
    name: "Dart",
    harness: dart,
    present: has("dart", ["--version"]),
    kinds: everyKind,
  },
  {
    name: "C#",
    harness: csharp,
    present: has("dotnet", ["--list-sdks"], "10."),
    kinds: everyKind,
  },
  {
    name: "GDScript",
    harness: gdscript,
    present: has("godot", ["--version"]),
    kinds: gdscriptKinds,
  },
];
const available = languages.filter(({ present }) => present);

/** Runs `inputs` (case name → JSON text) and returns the raw output per case. */
const roundTrip = (
  { harness }: Language,
  inputs: Record<string, string>,
): Record<string, string> =>
  JSON.parse(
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

const inputsFor = ({ kinds }: Language): Record<string, string> =>
  Object.fromEntries(
    cases
      .filter((entry) => kinds.includes(entry.kind))
      .map((entry) => [entry.name, JSON.stringify(entry.input)]),
  );

// Reduces an output to what the contract requires. Null and [] both mean
// absent (Dart writes null, GDScript writes [] for a missing list), and
// `__typename` only counts where the expected value carries it: Dart and
// Kotlin also tag objects outside a union.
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
          entry !== null &&
          !(Array.isArray(entry) && entry.length === 0) &&
          (key !== "__typename" || key in shape),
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
              consumer.kinds.includes(byName[name].kind),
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
