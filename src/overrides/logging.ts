/**
 * @description Side-effect import activating the shared server setup.
 * @summary Imports `@decaf-ts/for-http/server`, loading both the shared server
 * logging registration and the single-owner adapter/context overrides owned by
 * that module.
 * @description Contains no declarations of its own: importing
 * `@decaf-ts/for-http/server` pulls in that package's server logging module,
 * which registers the shared log parameter renderers (`ip`, `sessionId`,
 * `sessionType`) in the logging parameter registry and wires the server-side
 * logging behaviour reused by the Express handlers. It also loads the server
 * overrides (`Adapter.transformerFor`, `Adapter.flavoursToTransform`, and the
 * defensive `Context.prototype.toResponse` patch).
 *
 * The import runs because this module is loaded by `for-express/overrides/index`
 * — and therefore by `for-express/index` — so simply importing the package
 * activates these hooks. Kept as a separate file so the logging activation
 * stays isolated from the Express-specific override constants and
 * `ModelBuilder` extensions.
 */
import "@decaf-ts/for-http/server";
