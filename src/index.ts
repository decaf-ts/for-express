/**
 * @module for-express
 * @summary Express integration for decaf-ts, mirroring `@decaf-ts/for-nest` on top of `@decaf-ts/for-http/server`.
 * @description Express integration for decaf-ts.
 *
 * The module wires the framework-agnostic decaf server primitives from
 * `@decaf-ts/for-http/server` into an Express application: request
 * contextualization and handlers, auth, auto-generated model routes, SSE observer
 * events, error mapping and a fluent bootstrap helper.
 *
 * The Nest integration (`@decaf-ts/for-nest`) is the reference implementation;
 * this package mirrors its public surface while replacing Nest's DI/module system
 * with explicit Express middleware and routers.
 *
 * Importing the package root restores the static import-time contract: it loads
 * `./decoration` (applying the Express `@auth` decoration extension eagerly),
 * loads `./overrides` (loading the shared `@decaf-ts/for-http/server` statics
 * and registering the `Auth` `ModelBuilder` helper in the shared `Metadata`
 * `DecoratorCategories.MODEL_BUILDER` category), and registers the package
 * version with `Metadata.registerLibrary`. No separate setup step is required;
 * `package.json#sideEffects` lists the root, decoration, and override entries
 * that execute on import.
 */

import { Metadata } from "@decaf-ts/decoration";
import { PACKAGE_NAME, VERSION } from "./version";
import "./decoration";

export * from "./decoration"; // on top on purpose
export * from "./decaf-model";
export * from "./route-gates";
export * from "./auth";
export * from "./factory";
export * from "./overrides";
export * from "./request";
export * from "./constants";
export * from "./controllers";
export * from "./module";
export * from "./core-module";
export * from "./types";
export * from "./decorators";
export * from "./utils";
export * from "./events-module";

export * from "./version";

Metadata.allowReregistration(true);
try {
  Metadata.registerLibrary(PACKAGE_NAME, VERSION);
} finally {
  Metadata.allowReregistration(false);
}
