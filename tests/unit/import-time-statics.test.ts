import "reflect-metadata";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { it } from "@decaf-ts/for-testing";
import { DecoratorCategories, Metadata } from "@decaf-ts/decoration";
import { ModelBuilder } from "@decaf-ts/decorator-validation";
import { Adapter, auth, Context } from "@decaf-ts/core";
import * as entry from "../../src";
import { AUTH_META_KEY } from "../../src/auth/constants";
import { Auth } from "../../src/auth/decorators";

const PACKAGE_ROOT = resolve(__dirname, "../..");
const PACKAGE_VERSION = JSON.parse(
  readFileSync(resolve(PACKAGE_ROOT, "package.json"), "utf8")
).version as string;

const REMOVED_EXPORTS = [
  "installForExpress",
  "uninstallForExpress",
  "FOR_EXPRESS_EXTENSION",
  "ForExpressInstallation",
] as const;

const EXPECTED_SIDE_EFFECTS = [
  "./lib/esm/index.js",
  "./lib/cjs/index.cjs",
  "./lib/esm/decoration.js",
  "./lib/cjs/decoration.cjs",
  "./lib/esm/overrides/index.js",
  "./lib/cjs/overrides/index.cjs",
  "./lib/esm/overrides/ModelBuilderExtensions.js",
  "./lib/cjs/overrides/ModelBuilderExtensions.cjs",
  "./lib/esm/overrides/logging.js",
  "./lib/cjs/overrides/logging.cjs",
];

type ModuleKind = "esm" | "cjs";

function probeScript(moduleKind: ModuleKind, body: string): string {
  const header =
    moduleKind === "esm"
      ? [
          'import "reflect-metadata";',
          'import { DecoratorCategories, Metadata } from "@decaf-ts/decoration";',
          'import { ModelBuilder } from "@decaf-ts/decorator-validation";',
          'import { Adapter, auth, Context } from "@decaf-ts/core";',
          `import * as mod from ${JSON.stringify(
            pathToFileURL(resolve(PACKAGE_ROOT, "lib/esm/index.js")).href
          )};`,
        ]
      : [
          'require("reflect-metadata");',
          'const { DecoratorCategories, Metadata } = require("@decaf-ts/decoration");',
          'const { ModelBuilder } = require("@decaf-ts/decorator-validation");',
          'const { Adapter, auth, Context } = require("@decaf-ts/core");',
          `const mod = require(${JSON.stringify(
            resolve(PACKAGE_ROOT, "lib/cjs/index.cjs")
          )});`,
        ];
  return [...header, body].join("\n");
}

function runFreshProcess(moduleKind: ModuleKind, body: string): any {
  const args =
    moduleKind === "esm"
      ? ["--input-type=module", "-e", probeScript(moduleKind, body)]
      : ["-e", probeScript(moduleKind, body)];
  const output = execFileSync(process.execPath, args, {
    cwd: PACKAGE_ROOT,
    encoding: "utf8",
  });
  return JSON.parse(output.trim());
}

function freshImportProbe(moduleKind: ModuleKind) {
  return runFreshProcess(
    moduleKind,
    `
class ExtendedAuthProbe {}
auth("ProbeResource")(ExtendedAuthProbe);
const extensionAuthMeta = Metadata.get(ExtendedAuthProbe, "auth:meta");

class DirectAuthProbe {}
mod.Auth("DirectResource")(DirectAuthProbe);
const directAuthMeta = Metadata.get(DirectAuthProbe, "auth:meta");

const builder = ModelBuilder.builder();
builder.setName("ImportTimeExpressBuilder");
builder.Auth("BuilderResource");
const Built = builder.build();
const builderAuthMeta = Metadata.get(Built, "auth:meta");

console.log(JSON.stringify({
  packageName: mod.PACKAGE_NAME,
  version: mod.VERSION,
  library: Metadata.libraries()[mod.PACKAGE_NAME] ?? null,
  exports: Object.fromEntries(${JSON.stringify(REMOVED_EXPORTS)}.map((name) => [name, typeof mod[name]])),
  authCategory: typeof Metadata.decorators(DecoratorCategories.MODEL_BUILDER).Auth,
  builderAuth: typeof ModelBuilder.builder().Auth,
  builderProtoAuth: typeof ModelBuilder.prototype.Auth,
  extensionAuthMeta,
  directAuthMeta,
  builderAuthMeta,
  overrides: {
    transformerFor: typeof Adapter.transformerFor,
    flavoursToTransform: typeof Adapter.flavoursToTransform,
    toResponse: typeof Context.prototype.toResponse,
    ram: (Adapter.flavoursToTransform() || []).includes("ram"),
  },
}));
`
  );
}

class AuthProbe {
  resource?: string;
}

Auth("DirectResource")(AuthProbe as any);
const ExtAuthProbe = class ExtendedAuthProbe {};
auth("ProbeResource")(ExtAuthProbe as any);

describe("for-express import-time contract", () => {
  it("registers the library, applies the @auth extension and wires overrides on import", () => {
    expect(Metadata.libraries()[entry.PACKAGE_NAME]).toBe(entry.VERSION);
    expect(Metadata.get(AuthProbe as any, AUTH_META_KEY)).toBe("DirectResource");
    expect(Metadata.get(ExtAuthProbe as any, "auth:meta")).toBe(
      "ProbeResource"
    );
    expect(typeof (Adapter as any).transformerFor).toBe("function");
    expect(typeof (Adapter as any).flavoursToTransform).toBe("function");
    expect(typeof (Context as any).prototype.toResponse).toBe("function");
    expect((Adapter as any).flavoursToTransform()).toContain("ram");
  });

  it("registers Auth in Metadata MODEL_BUILDER and removes install exports", () => {
    const registered = Metadata.decorators(
      DecoratorCategories.MODEL_BUILDER
    ) as Record<string, any>;
    expect(typeof registered.Auth).toBe("function");
    expect(typeof (ModelBuilder.builder() as any).Auth).toBe("function");
    expect((ModelBuilder.prototype as any).Auth).toBeUndefined();
    for (const name of REMOVED_EXPORTS) {
      expect((entry as any)[name]).toBeUndefined();
    }
  });

  it("deletes the removed extensions module and stale explicit-install test", () => {
    for (const relative of [
      "src/extensions.ts",
      "tests/unit/explicit-install.test.ts",
    ]) {
      expect(existsSync(resolve(PACKAGE_ROOT, relative))).toBe(false);
    }
  });

  it("declares truthful sideEffects entries backed by source and built outputs", () => {
    const pkg = JSON.parse(
      readFileSync(resolve(PACKAGE_ROOT, "package.json"), "utf8")
    );
    expect(Array.isArray(pkg.sideEffects)).toBe(true);
    const sideEffects: string[] = pkg.sideEffects;
    for (const expected of EXPECTED_SIDE_EFFECTS) {
      expect(sideEffects).toContain(expected);
    }
    const builtAvailable = existsSync(resolve(PACKAGE_ROOT, "lib/esm"));
    for (const entryPath of sideEffects) {
      const builtPath = resolve(PACKAGE_ROOT, entryPath);
      const rel = entryPath.replace(/^\.\/lib\/(esm|cjs)\//, "");
      const sourceBase = rel.replace(/\.(js|cjs)$/, "");
      expect(
        [`src/${sourceBase}.ts`, `src/${sourceBase}/index.ts`].some((p) =>
          existsSync(resolve(PACKAGE_ROOT, p))
        )
      ).toBe(true);
      if (builtAvailable) {
        expect(existsSync(builtPath)).toBe(true);
      }
    }
  });

  for (const moduleKind of ["esm", "cjs"] as const) {
    it(`restores auth decoration, Auth builder, overrides and library on a fresh ${moduleKind} import`, () => {
      const result = freshImportProbe(moduleKind);

      expect(result.packageName).toBe("@decaf-ts/for-express");
      expect(result.version).toBe(PACKAGE_VERSION);
      expect(result.library).toBe(result.version);
      for (const name of REMOVED_EXPORTS) {
        expect(result.exports[name]).toBe("undefined");
      }
      expect(result.authCategory).toBe("function");
      expect(result.builderAuth).toBe("function");
      expect(result.builderProtoAuth).toBe("undefined");
      expect(result.extensionAuthMeta).toBe("ProbeResource");
      expect(result.directAuthMeta).toBe("DirectResource");
      expect(result.builderAuthMeta).toBe("BuilderResource");
      expect(result.overrides).toEqual({
        transformerFor: "function",
        flavoursToTransform: "function",
        toResponse: "function",
        ram: true,
      });
    });
  }
});
