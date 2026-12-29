/**
 * @description Barrel for the runtime overrides applied by the Express integration.
 * @summary Loads the shared server logging registration and re-exports the
 * Express-specific override constants and `ModelBuilder` extensions.
 * @description The side-effect import of `./logging` loads
 * `@decaf-ts/for-http/server`, which activates the shared server logging
 * parameter registration and is the single owner of the
 * `Adapter.transformerFor`, `Adapter.flavoursToTransform`, and defensive
 * `Context.prototype.toResponse` overrides. Express consumes those
 * single-owner statics through `@decaf-ts/for-http/server` instead of
 * redefining duplicate adapter or context patches; `DecafRequestContext`
 * retains its own `toResponse` override. This barrel is loaded by
 * `for-express/index`, so importing the package activates these modules.
 */
import "./logging";

export * from "./constants";
export * from "./ModelBuilderExtensions";
