import { execFileSync } from "node:child_process";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { it } from "@decaf-ts/for-testing";

const PACKAGE_ROOT = path.resolve(__dirname, "../..");

type ModuleKind = "esm" | "cjs";
const KINDS: ModuleKind[] = ["esm", "cjs"];

function modulePrelude(kind: ModuleKind): string {
  if (kind === "esm") {
    return [
      'import { Metadata } from "@decaf-ts/decoration";',
      'import { Model, ModelBuilder, ValidationKeys, model, required, validationFor } from "@decaf-ts/decorator-validation";',
      'import { Adapter, Context, table as tableDecorator, column as columnDecorator, pk as pkDecorator, tableName, relations, generatedBySequence, auth as coreAuth } from "@decaf-ts/core";',
      'import { pk as pkFn, pkProps as pkPropsFn, isGenerated } from "@decaf-ts/db-decorators";',
      'import * as mod from "./lib/esm/index.js";',
    ].join("\n");
  }
  return [
    'const { Metadata } = require("@decaf-ts/decoration");',
    'const { Model, ModelBuilder, ValidationKeys, model, required, validationFor } = require("@decaf-ts/decorator-validation");',
    'const { Adapter, Context, table: tableDecorator, column: columnDecorator, pk: pkDecorator, tableName, relations, generatedBySequence, auth: coreAuth } = require("@decaf-ts/core");',
    'const { pk: pkFn, pkProps: pkPropsFn, isGenerated } = require("@decaf-ts/db-decorators");',
    'const mod = require("./lib/cjs/index.cjs");',
  ].join("\n");
}

function runFreshProcess(kind: ModuleKind, body: string): any {
  const script = [modulePrelude(kind), body].join("\n");
  const args =
    kind === "esm"
      ? ["--input-type=module", "-e", script]
      : ["-e", script];
  const output = execFileSync(process.execPath, args, {
    cwd: PACKAGE_ROOT,
    encoding: "utf8",
    maxBuffer: 10 * 1024 * 1024,
  });
  const line = output
    .split("\n")
    .find((entry) => entry.startsWith("__RESULT__"));
  if (!line) throw new Error(`Fresh process produced no result: ${output}`);
  return JSON.parse(line.slice("__RESULT__".length));
}

const TRIGGER_NAMES = [
  "Auth",
  "Public",
  "RequireRoles",
  "RequireNamespaces",
  "SkipModelRoles",
  "SkipModelNamespaces",
  "controllerConfig",
  "expose",
] as const;

describe("for-express explicit install contract", () => {
  for (const kind of KINDS) {
    it(`registers security extensions on import while deferring install state (${kind})`, () => {
      const result = runFreshProcess(
        kind,
        `
const valueExports = ${JSON.stringify([
          "installForExpress",
          "uninstallForExpress",
          "FOR_EXPRESS_EXTENSION",
          "registerExpressDecorations",
        ])}.map((name) => [name, typeof mod[name]]);
const initial = {
  auth: typeof ModelBuilder.prototype.Auth,
  hasSupport: Object.prototype.hasOwnProperty.call(ModelBuilder.prototype, "__hasClassDecoratorSupport"),
  versionBefore: Metadata.libraries()[mod.PACKAGE_NAME] ?? null,
  forHttpBefore: {
    transformerFor: typeof Adapter.transformerFor,
    flavoursToTransform: typeof Adapter.flavoursToTransform,
    toResponse: typeof Context.prototype.toResponse,
    hooks: typeof Model.hooks,
  },
};
class PreAuth {}
coreAuth("PreResource")(PreAuth);
console.log("__RESULT__" + JSON.stringify({
  extension: mod.FOR_EXPRESS_EXTENSION,
  exports: Object.fromEntries(valueExports),
  initial,
  preAuthMeta: Metadata.get(PreAuth, mod.AUTH_META_KEY) ?? null,
  version: mod.VERSION,
}));
`
      );
      expect(result.extension).toBe("@decaf-ts/for-express");
      expect(result.exports).toEqual({
        installForExpress: "function",
        uninstallForExpress: "function",
        FOR_EXPRESS_EXTENSION: "string",
        registerExpressDecorations: "function",
      });
      expect(result.initial).toEqual({
        auth: "undefined",
        hasSupport: false,
        versionBefore: null,
        forHttpBefore: {
          transformerFor: "undefined",
          flavoursToTransform: "undefined",
          toResponse: "undefined",
          hooks: "undefined",
        },
      });
      expect(result.preAuthMeta).toBe("PreResource");
      expect(result.version).toBeTruthy();
    });

    it(`installs idempotently, disposes/restores and reinstalls (${kind})`, () => {
      const result = runFreshProcess(
        kind,
        `
const originalBuild = ModelBuilder.prototype.build;
const first = mod.installForExpress();
const second = mod.installForExpress();
const versionDuring = Metadata.libraries()[mod.PACKAGE_NAME] ?? null;
const forHttpInstalled = {
  transformerFor: typeof Adapter.transformerFor,
  flavours: Array.isArray(Adapter.flavoursToTransform?.()) ? Adapter.flavoursToTransform() : null,
  ramTransformer: Adapter.transformerFor?.("ram")?.name ?? null,
  toResponse: typeof Context.prototype.toResponse,
  hooks: typeof Model.hooks,
};
const installed = {
  sameHandle: first === second,
  name: first.name,
  auth: typeof ModelBuilder.prototype.Auth,
  hasSupport: ModelBuilder.prototype.__hasClassDecoratorSupport === true,
};
const builder = ModelBuilder.builder();
builder.setName("ContractModel");
const chained = builder.Auth("ContractResource") === builder;
const built = builder.build();
const builderMeta = Metadata.get(built, mod.AUTH_META_KEY);
class PostAuth {}
coreAuth("PostResource")(PostAuth);
const postAuthMeta = Metadata.get(PostAuth, mod.AUTH_META_KEY);

first.dispose();
let disposeTwiceError = null;
try {
  first.dispose();
} catch (error) {
  disposeTwiceError = String(error);
}
const disposed = {
  auth: typeof ModelBuilder.prototype.Auth,
  buildRestored: ModelBuilder.prototype.build === originalBuild,
  hasSupport: Object.prototype.hasOwnProperty.call(ModelBuilder.prototype, "__hasClassDecoratorSupport"),
};
const reinstalledHandle = mod.installForExpress();
const reinstalled = {
  fresh: reinstalledHandle !== first,
  sameName: reinstalledHandle.name === first.name,
  auth: typeof ModelBuilder.prototype.Auth,
};
reinstalledHandle.dispose();
mod.uninstallForExpress();
mod.uninstallForExpress();
const afterUninstall = {
  auth: typeof ModelBuilder.prototype.Auth,
  buildRestored: ModelBuilder.prototype.build === originalBuild,
};
const triggerDecorator = mod.Auth("TriggeredResource");
const decoratorTrigger = {
  auth: typeof ModelBuilder.prototype.Auth,
  returned: typeof triggerDecorator,
};
mod.uninstallForExpress();
const afterTriggerUninstall = {
  auth: typeof ModelBuilder.prototype.Auth,
  buildRestored: ModelBuilder.prototype.build === originalBuild,
};
const versionAfterUninstall = Metadata.libraries()[mod.PACKAGE_NAME] ?? null;
console.log("__RESULT__" + JSON.stringify({
  installed,
  versionDuring,
  forHttpInstalled,
  chained,
  builderMeta,
  postAuthMeta,
  disposed,
  disposeTwiceError,
  reinstalled,
  afterUninstall,
  decoratorTrigger,
  afterTriggerUninstall,
  versionAfterUninstall,
  version: mod.VERSION,
}));
`
      );
      expect(result.versionDuring).toBe(result.version);
      expect(result.versionAfterUninstall).toBe(result.version);
      expect(result.forHttpInstalled).toEqual({
        transformerFor: "function",
        flavours: ["ram"],
        ramTransformer: "RamTransformer",
        toResponse: "function",
        hooks: "function",
      });
      expect(result.installed).toEqual({
        sameHandle: true,
        name: "@decaf-ts/for-express",
        auth: "function",
        hasSupport: true,
      });
      expect(result.chained).toBe(true);
      expect(result.builderMeta).toBe("ContractResource");
      expect(result.postAuthMeta).toBe("PostResource");
      expect(result.disposed).toEqual({
        auth: "undefined",
        buildRestored: true,
        hasSupport: false,
      });
      expect(result.disposeTwiceError).toBeNull();
      expect(result.reinstalled).toEqual({
        fresh: true,
        sameName: true,
        auth: "function",
      });
      expect(result.afterUninstall).toEqual({
        auth: "undefined",
        buildRestored: true,
      });
      expect(result.decoratorTrigger).toEqual({
        auth: "function",
        returned: "function",
      });
      expect(result.afterTriggerUninstall).toEqual({
        auth: "undefined",
        buildRestored: true,
      });
    });

    it(`triggers install from every decorator factory (${kind})`, () => {
      const result = runFreshProcess(
        kind,
        `
const triggers = [
  ["Auth", () => mod.Auth("Product")],
  ["Public", () => mod.Public()],
  ["RequireRoles", () => mod.RequireRoles("admin")],
  ["RequireNamespaces", () => mod.RequireNamespaces("tenant")],
  ["SkipModelRoles", () => mod.SkipModelRoles()],
  ["SkipModelNamespaces", () => mod.SkipModelNamespaces()],
  ["controllerConfig", () => mod.controllerConfig({})],
  ["expose", () => mod.expose("ram")],
];
const results = {};
for (const [name, invoke] of triggers) {
  mod.uninstallForExpress();
  const before = typeof ModelBuilder.prototype.Auth;
  let returnedType = null;
  let error = null;
  try {
    returnedType = typeof invoke();
  } catch (caught) {
    error = String(caught && caught.stack ? caught.stack : caught);
  }
  results[name] = {
    before,
    after: typeof ModelBuilder.prototype.Auth,
    returnedType,
    error,
  };
  mod.uninstallForExpress();
}
console.log("__RESULT__" + JSON.stringify(results));
`
      );
      for (const name of TRIGGER_NAMES) {
        expect(result[name]).toEqual({
          before: "undefined",
          after: "function",
          returnedType: "function",
          error: null,
        });
      }
    });

    it(`keeps migrated free functions working without install (${kind})`, () => {
      const result = runFreshProcess(
        kind,
        `
mod.uninstallForExpress();
class FreeModel extends Model {
  constructor(arg) {
    super(arg);
  }
}
model()(FreeModel);
tableDecorator("free_contract_models")(FreeModel);
columnDecorator()(FreeModel.prototype, "id");
pkDecorator({ type: String, generated: false })(FreeModel.prototype, "id");
columnDecorator()(FreeModel.prototype, "name");
required()(FreeModel.prototype, "name");
const validation = validationFor(FreeModel, "name");
console.log("__RESULT__" + JSON.stringify({
  authAfterDecorators: typeof ModelBuilder.prototype.Auth,
  tableName: tableName(FreeModel),
  pk: pkFn(FreeModel),
  pkPropsType: typeof pkPropsFn(FreeModel),
  isGenerated: isGenerated(FreeModel, "id"),
  relationsIsArray: Array.isArray(relations(FreeModel)),
  generatedBySequence: generatedBySequence(FreeModel, "id"),
  validationRequired: !!(validation && validation[ValidationKeys.REQUIRED]),
}));
`
      );
      expect(result).toEqual({
        authAfterDecorators: "undefined",
        tableName: "free_contract_models",
        pk: "id",
        pkPropsType: "object",
        isGenerated: false,
        relationsIsArray: true,
        generatedBySequence: false,
        validationRequired: true,
      });
    });
  }

  it("keeps route argument parse helpers unaffected without install", async () => {
    const { uninstallForExpress } = await import("../../src/extensions");
    uninstallForExpress();
    const { resolveRouteArgs } = await import(
      "../../src/decaf-model/FromModelController"
    );
    const { ModelBuilder } = await import("@decaf-ts/decorator-validation");

    const args = resolveRouteArgs(
      { method: "POST", path: "" },
      { params: {}, query: {}, body: { id: "p-1" } } as any
    );
    expect(args).toEqual([{ id: "p-1" }]);
    expect((ModelBuilder.prototype as any).Auth).toBeUndefined();
  });
});

type CrossPackageFacade = "nest" | "express";
const CROSS_PACKAGE_INSTALL_ORDERS: ReadonlyArray<
  ReadonlyArray<CrossPackageFacade>
> = [
  ["nest", "express"],
  ["express", "nest"],
];
const CROSS_PACKAGE_DISPOSAL_ORDERS = ["predecessor", "override"] as const;

function crossPackageDisposalScript(
  kind: ModuleKind,
  installOrder: ReadonlyArray<CrossPackageFacade>,
  disposalOrder: "predecessor" | "override"
): string {
  const nestEntry =
    kind === "esm"
      ? pathToFileURL(
          path.resolve(PACKAGE_ROOT, "../for-nest/lib/esm/index.js")
        ).href
      : path.resolve(PACKAGE_ROOT, "../for-nest/lib/cjs/index.cjs");
  const nestLoad =
    kind === "esm"
      ? `await import(${JSON.stringify(nestEntry)})`
      : `require(${JSON.stringify(nestEntry)})`;
  return `
const nest = ${nestLoad};
const express = mod;
const supportSymbol = Symbol.for("@decaf-ts/class-decorator-support");
const originalBuild = ModelBuilder.prototype.build;
function metaFor(built, key) {
  return Metadata.get(built, key) ?? Reflect.getMetadata(key, built) ?? null;
}
function snapshot() {
  return {
    refs: ModelBuilder.prototype[supportSymbol]?.refs ?? null,
    hasSupportMarker: Object.prototype.hasOwnProperty.call(ModelBuilder.prototype, "__hasClassDecoratorSupport"),
    hasSupport: ModelBuilder.prototype.__hasClassDecoratorSupport === true,
    supportSymbolOwn: Object.prototype.hasOwnProperty.call(ModelBuilder.prototype, supportSymbol),
    auth: typeof ModelBuilder.prototype.Auth,
    buildRestored: ModelBuilder.prototype.build === originalBuild,
    buildWrapped: ModelBuilder.prototype.build !== originalBuild,
    decorateClass: typeof ModelBuilder.prototype.decorateClass,
  };
}
const installOrder = ${JSON.stringify(installOrder)};
const disposalOrder = ${JSON.stringify(disposalOrder)};
const facades = { nest, express };
const handles = {};
for (const name of installOrder) {
  handles[name] = name === "nest" ? nest.installForNest() : express.installForExpress();
}
const afterInstall = snapshot();
let builtCount = 0;
function buildWith(ownerName) {
  const facade = facades[ownerName];
  const builder = ModelBuilder.builder();
  builder.setName("OrderModel" + (++builtCount));
  const chained = builder.Auth("OrderResource") === builder;
  const built = builder.build();
  return { chained, meta: metaFor(built, facade.AUTH_META_KEY) };
}
const bothActive = buildWith(installOrder[1]);
const firstDisposed = disposalOrder === "predecessor" ? installOrder[0] : installOrder[1];
const secondDisposed = disposalOrder === "predecessor" ? installOrder[1] : installOrder[0];
handles[firstDisposed].dispose();
const whileOneActive = snapshot();
const afterFirstDispose = buildWith(secondDisposed);
let firstDisposeTwiceError = null;
try {
  handles[firstDisposed].dispose();
} catch (error) {
  firstDisposeTwiceError = String(error);
}
handles[secondDisposed].dispose();
const afterBothDispose = snapshot();
console.log("__RESULT__" + JSON.stringify({
  installOrder,
  disposalOrder,
  firstDisposed,
  secondDisposed,
  afterInstall,
  bothActive,
  whileOneActive,
  afterFirstDispose,
  firstDisposeTwiceError,
  afterBothDispose,
}));
`;
}

describe("cross-package explicit install override disposal matrix", () => {
  for (const kind of KINDS) {
    for (const installOrder of CROSS_PACKAGE_INSTALL_ORDERS) {
      for (const disposalOrder of CROSS_PACKAGE_DISPOSAL_ORDERS) {
        it(`restores clean ModelBuilder state (${kind}, install ${installOrder.join("->")}, dispose ${disposalOrder})`, () => {
          const result = runFreshProcess(
            kind,
            crossPackageDisposalScript(kind, installOrder, disposalOrder)
          );
          expect(result.installOrder).toEqual(installOrder);
          expect(result.disposalOrder).toBe(disposalOrder);
          expect(result.afterInstall).toEqual({
            refs: 2,
            hasSupportMarker: true,
            hasSupport: true,
            supportSymbolOwn: true,
            auth: "function",
            buildRestored: false,
            buildWrapped: true,
            decorateClass: "function",
          });
          expect(result.bothActive).toEqual({
            chained: true,
            meta: "OrderResource",
          });
          expect(result.whileOneActive).toEqual({
            refs: 1,
            hasSupportMarker: true,
            hasSupport: true,
            supportSymbolOwn: true,
            auth: "function",
            buildRestored: false,
            buildWrapped: true,
            decorateClass: "function",
          });
          expect(result.afterFirstDispose).toEqual({
            chained: true,
            meta: "OrderResource",
          });
          expect(result.firstDisposeTwiceError).toBeNull();
          expect(result.afterBothDispose).toEqual({
            refs: null,
            hasSupportMarker: false,
            hasSupport: false,
            supportSymbolOwn: false,
            auth: "undefined",
            buildRestored: true,
            buildWrapped: false,
            decorateClass: "function",
          });
        });
      }
    }
  }
});
