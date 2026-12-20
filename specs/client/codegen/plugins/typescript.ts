/**
 * TypeScript Plugin
 *
 * Prints the package's public types from the same IR the native plugins read.
 * TypeScript has no decoders, so enums are string literal unions and unions
 * are plain type unions.
 */

import { generatedFileHeader } from '../core/generated-header.js';
import { renderStoreIdentityResolver, renderStoreIds } from '../core/store-ids.js';
import type { IRArg, IREnum, IRField, IRInput, IRInterface, IRObject, IROperation, IROperationField, IRSchema, IRType, IRUnion } from '../core/types.js';
import { GRAPHQL_TO_TYPESCRIPT, PLATFORM_TYPE_DEFAULTS } from '../core/utils.js';
import { CodegenPlugin } from './base-plugin.js';

type Direction = 'input' | 'output';

// A published name that differs from its SDL spelling; renaming it is a breaking change.
const PUBLISHED_NAMES: Readonly<Record<string, string>> = {
  PromotionalOfferJWSInputIOS: 'PromotionalOfferJwsInputIOS',
};

// Declarations, fields and enum members are printed in code-unit order of their names.
const byName = <T extends { name: string }>(items: readonly T[]): T[] => [...items].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));

const literalUnion = (values: readonly string[]): string => values.map((value) => `'${value}'`).join(' | ');

const productLiterals = (key: 'platform' | 'type'): string => literalUnion([...new Set(Object.values(PLATFORM_TYPE_DEFAULTS).map((defaults) => defaults[key]))].sort());

export class TypeScriptPlugin extends CodegenPlugin {
  readonly name = 'typescript';
  readonly fileExtension = 'ts';
  readonly keywords = new Set<string>();

  private schema!: IRSchema;
  private declarations: { name: string; lines: string[] }[] = [];

  mapScalar(name: string, direction: Direction = 'output'): string {
    const scalar = name === 'Void' ? 'void' : GRAPHQL_TO_TYPESCRIPT[name]?.[direction];
    if (!scalar) throw new Error(`Unsupported TypeScript scalar: ${name}`);
    return scalar;
  }

  mapType(type: IRType, direction: Direction = 'output'): string {
    if (type.kind === 'list') return `${this.nullableType(type.elementType!, direction)}[]`;
    if (type.kind === 'scalar') return this.mapScalar(type.name!, direction);
    return this.typeName(type.name!);
  }

  escapeKeyword(name: string): string {
    return name;
  }

  enumValueCase(name: string): string {
    return name;
  }

  fieldNameCase(name: string): string {
    return name;
  }

  generate(schema: IRSchema): string {
    this.schema = schema;
    this.declarations = [];
    schema.enums.forEach((irEnum) => this.generateEnum(irEnum));
    schema.interfaces.forEach((irInterface) => this.generateInterface(irInterface));
    schema.objects.forEach((irObject) => this.generateObject(irObject));
    schema.inputs.forEach((irInput) => this.generateInput(irInput));
    schema.unions.forEach((irUnion) => this.generateUnion(irUnion));
    schema.operations.forEach((irOperation) => this.generateOperation(irOperation));

    this.lines = [];
    this.generateHeader();
    // Declarations are separated by a blank line; the helpers follow the last one directly.
    this.lines.push(...byName(this.declarations).flatMap((declaration, index) => (index === 0 ? declaration.lines : ['', ...declaration.lines])));
    for (const operation of byName(schema.operations)) {
      this.generateOperationHelpers(operation);
    }
    return this.lines.join('\n');
  }

  generateHeader(): void {
    this.lines.push(...generatedFileHeader(), '', renderStoreIds('typescript'), renderStoreIdentityResolver('typescript'));
  }

  generateEnum(irEnum: IREnum): void {
    if (!irEnum.isErrorCode) {
      this.declare(irEnum.name, irEnum.description, [`export type ${irEnum.name} = ${literalUnion(irEnum.values.map((value) => value.rawValue))};`]);
      return;
    }
    // ErrorCode stays a runtime enum so callers can compare against its members.
    this.declare(irEnum.name, irEnum.description, [
      `export enum ${irEnum.name} {`,
      ...byName(irEnum.values).flatMap((value, index, values) => [
        ...this.docComment(value.description, '  '),
        `  ${value.name} = '${value.rawValue}'${index === values.length - 1 ? '' : ','}`,
      ]),
      '}',
    ]);
  }

  generateInterface(irInterface: IRInterface): void {
    const isProductCommon = irInterface.name === 'ProductCommon';
    const literals: Record<string, string> = isProductCommon ? { platform: productLiterals('platform'), type: productLiterals('type') } : {};
    this.declare(irInterface.name, irInterface.description, [
      `export interface ${irInterface.name} {`,
      ...this.properties(irInterface.fields, 'output', literals),
      // The published file has a space after this brace; the output stays byte-identical.
      isProductCommon ? '} ' : '}',
    ]);
  }

  generateObject(irObject: IRObject): void {
    if (irObject.name === 'VoidResult') {
      this.declare(irObject.name, irObject.description, ['export type VoidResult = void;']);
      return;
    }
    if (irObject.isResultUnion) {
      this.declare(irObject.name, irObject.description, [`export type ${irObject.name} = ${this.resultUnion(irObject, false)};`]);
      return;
    }
    if (this.declareArgsWrapper(irObject, 'output')) return;
    const defaults = PLATFORM_TYPE_DEFAULTS[irObject.name];
    const literals: Record<string, string> = defaults ? { platform: `'${defaults.platform}'`, type: `'${defaults.type}'` } : {};
    const heritage = irObject.interfaces.length > 0 ? ` extends ${irObject.interfaces.join(', ')}` : '';
    this.declare(irObject.name, irObject.description, [`export interface ${irObject.name}${heritage} {`, ...this.properties(irObject.fields, 'output', literals), '}']);
  }

  generateInput(irInput: IRInput): void {
    if (irInput.customTypeKind === 'PurchaseInput') {
      // Callers pass the purchase they received; the contract check keeps the SDL fields a subset of it.
      this.requireCustomInputFields(irInput);
      this.declare(irInput.name, irInput.description, ['export type PurchaseInput = Purchase;']);
      return;
    }
    if (irInput.customTypeKind === 'RequestPurchaseProps') {
      this.generateRequestPurchaseProps(irInput);
      return;
    }
    if (this.declareArgsWrapper(irInput, 'input')) return;
    const name = this.typeName(irInput.name);
    this.declare(name, irInput.description, [`export interface ${name} {`, ...this.properties(irInput.fields, 'input'), '}']);
  }

  generateUnion(irUnion: IRUnion): void {
    this.declare(irUnion.name, irUnion.description, [`export type ${irUnion.name} = ${byName(irUnion.members).map((member) => member.name).join(' | ')};`]);
  }

  generateOperation(irOperation: IROperation): void {
    const fields = this.operationFields(irOperation);
    const isAsync = irOperation.kind !== 'Subscription';
    const lines = [`export interface ${irOperation.name} {`];
    for (const field of fields) {
      const returned = this.returnType(field);
      const type = isAsync ? `Promise<${returned}>` : returned;
      lines.push(...this.docComment(field.description, '  '), `  ${field.name}${field.returnType.nullable ? '?' : ''}: ${type};`);
    }
    lines.push('}');
    // The Args types sort right after their root, as one block.
    for (const field of fields) {
      if (field.args.length === 0) continue;
      const name = this.argsTypeName(irOperation, field);
      const [only] = field.args;
      if (field.args.length === 1) {
        lines.push('', ...this.docComment(this.deprecationTag(only)), `export type ${name} = ${this.wrappedType(only, 'input')};`);
      } else {
        const args = field.args.map((arg) => ({ ...arg, description: this.deprecationTag(arg) }));
        lines.push('', `export interface ${name} {`, ...this.properties(args, 'input'), '}');
      }
    }
    this.declare(irOperation.name, irOperation.description, lines);
  }

  // The purchase and subscription props are one request keyed by `type`.
  private generateRequestPurchaseProps(irInput: IRInput): void {
    const [purchase, subscription, type] = this.requireCustomInputFields(irInput);
    const wireValue = (valueName: string): string => {
      const value = this.schema.enums.find((irEnum) => irEnum.name === type.type.name)?.values.find((candidate) => candidate.name === valueName);
      if (!value) throw new Error(`${irInput.name} needs ${type.type.name}.${valueName}.`);
      return value.rawValue;
    };
    const variant = (request: IRField, valueName: string) => [
      '  | {',
      ...this.docComment(request.description, '      '),
      `      request: ${request.type.name};`,
      ...this.docComment(type.description, '      '),
      `      type: '${wireValue(valueName)}';`,
    ];
    this.declare(irInput.name, irInput.description, [
      `export type ${irInput.name} =`,
      ...variant(purchase, 'InApp'),
      '    }',
      ...variant(subscription, 'Subs'),
      '    };',
    ]);
  }

  private generateOperationHelpers(irOperation: IROperation): void {
    const root = irOperation.name;
    const map = `${root}ArgsMap`;
    this.lines.push(
      `// -- ${root} helper types (auto-generated)`,
      `export type ${map} = {`,
      ...this.operationFields(irOperation).map((field) => `  ${field.name}: ${this.argsMapType(irOperation, field)};`),
      '};',
      '',
      `export type ${root}Field<K extends keyof ${root}> =`,
      `  ${map}[K] extends never`,
      `    ? () => NonNullable<${root}[K]>`,
      `    : undefined extends ${map}[K]`,
      `      ? (args?: ${map}[K]) => NonNullable<${root}[K]>`,
      `      : (args: ${map}[K]) => NonNullable<${root}[K]>;`,
      '',
      `export type ${root}FieldMap = {`,
      `  [K in keyof ${root}]?: ${root}Field<K>;`,
      '};',
      `// -- End ${root.toLowerCase()} helper types`,
      '',
    );
  }

  private declare(name: string, description: string | undefined, lines: string[]): void {
    this.declarations.push({ name, lines: [...this.docComment(description), ...lines] });
  }

  private docComment(description: string | undefined, indent = ''): string[] {
    if (!description) return [];
    // A comment terminator inside the text would end the JSDoc block early.
    const lines = description.replace(/\*\//g, '*\\/').split(/\r?\n/);
    if (lines.length === 1) return [`${indent}/** ${lines[0]} */`];
    return [`${indent}/**`, ...lines.map((line) => `${indent} * ${line}`.trimEnd()), `${indent} */`];
  }

  private typeName(name: string): string {
    return PUBLISHED_NAMES[name] ?? name;
  }

  private nullableType(type: IRType, direction: Direction): string {
    const mapped = this.mapType(type, direction);
    return type.nullable ? `(${mapped} | null)` : mapped;
  }

  // A nullable value may be omitted, and so may an input or argument with an SDL default.
  private omittable(field: IRField | IRArg, direction: Direction): boolean {
    return field.type.nullable || (direction === 'input' && field.defaultValue !== undefined);
  }

  // The type of a value that stands alone instead of being a property.
  private wrappedType(field: IRField | IRArg, direction: Direction): string {
    const type = this.nullableType(field.type, direction);
    return this.omittable(field, direction) ? `${type} | undefined` : type;
  }

  // A single-field `*Args` wrapper is its field's type, as the IR resolves it in return positions.
  private declareArgsWrapper(wrapper: IRObject | IRInput, direction: Direction): boolean {
    if (!wrapper.name.endsWith('Args') || wrapper.fields.length !== 1) return false;
    this.declare(wrapper.name, wrapper.description, [`export type ${wrapper.name} = ${this.wrappedType(wrapper.fields[0], direction)};`]);
    return true;
  }

  private properties(fields: readonly (IRField | IRArg)[], direction: Direction, literals: Record<string, string> = {}): string[] {
    return byName(fields).flatMap((field) => {
      // Own keys only: a field named `toString` must not pick up Object.prototype.
      const type = Object.hasOwn(literals, field.name) ? literals[field.name] : this.nullableType(field.type, direction);
      return [...this.docComment(field.description, '  '), `  ${field.name}${this.omittable(field, direction) ? '?' : ''}: ${type};`];
    });
  }

  // An argument's Args type documents only its deprecation.
  private deprecationTag(arg: IRArg): string | undefined {
    const reason = this.deprecationReason(arg.description);
    return reason ? `@deprecated ${reason}` : undefined;
  }

  private operationFields(irOperation: IROperation): IROperationField[] {
    return byName(irOperation.fields).filter((field) => field.name !== '_placeholder');
  }

  private resultUnion(irObject: IRObject, nullable: boolean): string {
    const entries = byName((irObject.resultUnionEntries ?? []).map((entry) => ({ ...entry, name: entry.fieldName })));
    const members = [...new Set(entries.map((entry) => this.mapType(entry.type)))];
    if (nullable || entries.some((entry) => entry.type.nullable)) members.push('null');
    return members.join(' | ');
  }

  private returnType(field: IROperationField): string {
    const wrapper = this.schema.objects.find((object) => object.name === field.returnType.name && object.isResultUnion);
    if (wrapper) return `(${this.resultUnion(wrapper, field.returnType.nullable)})`;
    // The resolved type already turns VoidResult into void and unwraps a single-field Args object.
    return this.nullableType(field.resolvedReturnType, 'output');
  }

  private argsTypeName(irOperation: IROperation, field: IROperationField): string {
    const pascal = `${field.name[0].toUpperCase()}${field.name.slice(1)}`.replace(/IOS/g, 'Ios');
    return `${irOperation.name}${pascal}Args`;
  }

  private argsMapType(irOperation: IROperation, field: IROperationField): string {
    if (field.args.length === 0) return 'never';
    const name = this.argsTypeName(irOperation, field);
    return field.args.length > 1 && field.args.every((arg) => this.omittable(arg, 'input')) ? `${name} | undefined` : name;
  }
}
