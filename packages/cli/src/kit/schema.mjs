const reserved = new Set([
  "apiKey",
  "sourceAuth",
  "requestIp",
  "correlationId",
  "now",
]);

function jsonSchema(validator) {
  if (["string", "id"].includes(validator.type)) return { type: "string" };
  if (["number", "float64"].includes(validator.type)) return { type: "number" };
  if (validator.type === "boolean") return { type: "boolean" };
  if (validator.type === "null") return { type: "null" };
  if (validator.type === "literal") return { const: validator.value };
  if (validator.type === "union")
    return { anyOf: validator.value.map(jsonSchema) };
  if (validator.type === "array")
    return { type: "array", items: jsonSchema(validator.value) };
  if (validator.type === "object") {
    return {
      type: "object",
      properties: Object.fromEntries(
        Object.entries(validator.value).map(([key, field]) => [
          key,
          jsonSchema(field.fieldType),
        ]),
      ),
      required: Object.entries(validator.value)
        .filter(([, field]) => !field.optional)
        .map(([key]) => key),
      additionalProperties: false,
    };
  }
  if (validator.type === "record")
    return {
      type: "object",
      additionalProperties: jsonSchema(
        validator.values.fieldType ?? validator.values,
      ),
    };
  return {};
}

export function commandSchema(operation) {
  const fields = Object.fromEntries(
    Object.entries(operation.args.value ?? {}).filter(
      ([key]) => !reserved.has(key),
    ),
  );
  if (operation.args.value?.apiKey)
    fields.projectId = { fieldType: { type: "string" }, optional: false };
  return {
    command: operation.command,
    effect: operation.effect,
    inputSchema: jsonSchema({ type: "object", value: fields }),
    aliases: {
      "--project": "projectId",
      "--org": "organizationId",
      "--key": "keyId",
    },
    options: [
      "--file",
      "--json",
      "--base-url",
      "--yes",
      "--output",
      ...(operation.effect === "sync" && operation.kind !== "local"
        ? ["--dry-run", "--apply"]
        : []),
      ...(operation.command === "sync products" ? ["--wait", "--timeout"] : []),
      ...(operation.command === "catalog apply"
        ? ["--timeout", "--push-pending"]
        : []),
      ...(["credentials google", "credentials apple"].includes(
        operation.command,
      )
        ? ["--credential-file"]
        : []),
      ...(operation.command === "files upload" ? ["--path"] : []),
    ],
  };
}

/** Every place `value` breaks `schema` (from `jsonSchema`), with its path. */
export function schemaErrors(value, schema, path) {
  const fail = (message) => [{ path, message }];
  if (Object.hasOwn(schema, "const"))
    return value === schema.const
      ? []
      : fail(`must be ${JSON.stringify(schema.const)}`);
  if (schema.anyOf) {
    if (
      schema.anyOf.some((option) => !schemaErrors(value, option, path).length)
    )
      return [];
    const choices = schema.anyOf.map((option) => JSON.stringify(option.const));
    return fail(
      schema.anyOf.every((option) => Object.hasOwn(option, "const"))
        ? `must be one of ${choices.join(", ")}`
        : "has an unsupported value",
    );
  }
  if (schema.type === "array")
    return Array.isArray(value)
      ? value.flatMap((item, index) =>
          schemaErrors(item, schema.items, `${path}[${index}]`),
        )
      : fail("must be an array");
  if (schema.type === "object") {
    if (typeof value !== "object" || value === null || Array.isArray(value))
      return fail("must be an object");
    const missing = (schema.required ?? [])
      .filter((key) => !Object.hasOwn(value, key))
      .map((key) => ({ path: `${path}.${key}`, message: "is required" }));
    return missing.concat(
      Object.entries(value).flatMap(([key, item]) => {
        const field = Object.hasOwn(schema.properties ?? {}, key)
          ? schema.properties[key]
          : schema.additionalProperties;
        if (field === false)
          return [{ path: `${path}.${key}`, message: "is not a known field" }];
        return field === undefined || field === true
          ? []
          : schemaErrors(item, field, `${path}.${key}`);
      }),
    );
  }
  if (schema.type === "null") return value === null ? [] : fail("must be null");
  if (schema.type === "number")
    return typeof value === "number" && Number.isFinite(value)
      ? []
      : fail("must be a number");
  return !schema.type || typeof value === schema.type
    ? []
    : fail(`must be a ${schema.type}`);
}
