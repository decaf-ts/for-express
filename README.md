![Banner](./workdocs/assets/decaf-logo.svg)

## Express decaf integration

`@decaf-ts/for-express` — Express.js integration layer of decaf-ts, built on
`@decaf-ts/for-http/server`.

![Licence](https://img.shields.io/github/license/decaf-ts/for-express.svg?style=plastic)
![GitHub language count](https://img.shields.io/github/languages/count/decaf-ts/for-express?style=plastic)
![GitHub top language](https://img.shields.io/github/languages/top/decaf-ts/for-express?style=plastic)

[![Build & Test](https://github.com/decaf-ts/for-express/actions/workflows/jest-coverage.yaml/badge.svg?event=pull_request)](https://github.com/decaf-ts/for-express/actions/workflows/jest-coverage.yaml)
[![CodeQL](https://github.com/decaf-ts/for-express/actions/workflows/codeql-analysis.yml/badge.svg)](https://github.com/decaf-ts/for-express/actions/workflows/codeql-analysis.yml)
[![Snyk Analysis](https://github.com/decaf-ts/for-express/actions/workflows/snyk-analysis.yaml/badge.svg)](https://github.com/decaf-ts/for-express/actions/workflows/snyk-analysis.yaml)
[![Release](https://github.com/decaf-ts/for-express/actions/workflows/release-on-merge-pr.yml/badge.svg?event=pull_request)](https://github.com/decaf-ts/for-express/actions/workflows/release-on-merge-pr.yml)

![Open Issues](https://img.shields.io/github/issues/decaf-ts/for-express.svg)
![Closed Issues](https://img.shields.io/github/issues-closed/decaf-ts/for-express.svg)
![Pull Requests](https://img.shields.io/github/issues-pr-closed/decaf-ts/for-express.svg)
![Maintained](https://img.shields.io/badge/Maintained%3F-yes-green.svg)

![Forks](https://img.shields.io/github/forks/decaf-ts/for-express.svg)
![Stars](https://img.shields.io/github/stars/decaf-ts/for-express.svg)
![Watchers](https://img.shields.io/github/watchers/decaf-ts/for-express.svg)

![Node Version](https://img.shields.io/badge/dynamic/json.svg?url=https%3A%2F%2Fraw.githubusercontent.com%2Fdecaf-ts%2Ffor-express%2Fmaster%2Fpackage.json&label=Node&query=$.engines.node&colorB=blue)
![NPM Version](https://img.shields.io/badge/dynamic/json.svg?url=https%3A%2F%2Fraw.githubusercontent.com%2Fdecaf-ts%2Ffor-express%2Fmaster%2Fpackage.json&label=NPM&query=$.engines.npm&colorB=purple)

Documentation available [here](https://decaf-ts.github.io/for-express/)

Minimal size: 108.7 KB kb gzipped


### Description

[![Banner](./workdocs/assets/decaf-logo.svg)](https://decaf-ts.github.io/for-express/)

## Express integration for decaf-ts

`@decaf-ts/for-express` binds the framework-agnostic server primitives of
[`@decaf-ts/for-http/server`](https://github.com/decaf-ts/for-http) onto the
[Express](https://expressjs.com/) runtime: request contextualization and
handlers, auth, auto-generated model routes, SSE observer events, error
mapping, OpenAPI/Swagger helpers, a fluent bootstrap helper and a small CLI.

The Nest integration ([`@decaf-ts/for-nest`](https://github.com/decaf-ts/for-nest))
is the reference implementation; this package mirrors its public surface while
replacing Nest's DI/module system with explicit Express middleware and routers.


## How to Use

- [Initial Setup](./workdocs/tutorials/For%20Developers.md#_initial-setup_)
- [Installation](./workdocs/tutorials/For%20Developers.md#installation)
- [Scripts](./workdocs/tutorials/For%20Developers.md#scripts)
- [Linting](./workdocs/tutorials/For%20Developers.md#testing)
- [CI/CD](./workdocs/tutorials/For%20Developers.md#continuous-integrationdeployment)
- [Publishing](./workdocs/tutorials/For%20Developers.md#publishing)
- [Structure](./workdocs/tutorials/For%20Developers.md#repository-structure)
- [IDE Integrations](./workdocs/tutorials/For%20Developers.md#ide-integrations)
  - [VSCode(ium)](./workdocs/tutorials/For%20Developers.md#visual-studio-code-vscode)
  - [WebStorm](./workdocs/tutorials/For%20Developers.md#webstorm)
- [Considerations](./workdocs/tutorials/For%20Developers.md#considerations)

---

## Runtime statics

Importing `@decaf-ts/for-express` restores the static import-time contract
eagerly, with no separate setup step:

- `./decoration` applies the Express `@auth` model decorator extension
  (`PersistenceKeys.AUTH`), so hand-written controllers using core `@auth`
  cannot fail open.
- `./overrides` loads `@decaf-ts/for-http/server` (which applies the shared
  `Adapter.transformerFor`, `Adapter.flavoursToTransform`, and
  `Context.prototype.toResponse` statics and the HTTP log parameter
  registrations) and registers the `Auth` `ModelBuilder` helper in the shared
  `Metadata` `DecoratorCategories.MODEL_BUILDER` category.
- The root entry registers the package version with
  `Metadata.registerLibrary`.

`package.json#sideEffects` lists the root, decoration, and override entries that
execute on import, so bundlers such as esbuild 0.28.2 retain the package root's
re-export chain and eager registration while unused exports still tree-shake.

```ts
import "@decaf-ts/for-express";
import { Adapter } from "@decaf-ts/core";
import { ModelBuilder } from "@decaf-ts/decorator-validation";

const builder = ModelBuilder.builder();
builder.setName("ResourceBuilder");
builder.Auth("Resource");
const Resource = builder.build();

const transformer = Adapter.transformerFor("ram");
const flavours = Adapter.flavoursToTransform();
```

## Module Configuration

### `DecafModule.forRoot(options)`

The main entry point. Boots persistence, builds the request pipeline, mounts the
auto-generated model routes and (when enabled) the SSE events router, and
returns a mountable Express `Router`.

```ts
import express from "express";
import { DecafModule, DecafAuthHandler, ExpressBootstraper } from "@decaf-ts/for-express";

class ApiAuthHandler extends DecafAuthHandler {
  constructor() {
    super();
  }
}

const app = express();
app.use(express.json());

const decaf = await DecafModule.forRoot({
  conf: [
    [MyAdapter, myConfig, new MyTransformer()],
  ],
  autoControllers: true,
  authHandler: new ApiAuthHandler(),
  handlers: [ImpersonateHandler],
  observerOptions: { enableObserverEvents: true },
  initialization: async () => { /* e.g. await Service.boot(); */ },
});

app.use(decaf.router);

await ExpressBootstraper
  .initialize(app)
  .enableCors("*")
  .useGlobalFilters()
  .start(3000);
```

`DecafModule.forRoot` returns an `ExpressDecafApp`:

| Property | Type | Description |
|---|---|---|
| `router` | `Router` | Router mounting the request pipeline, model routes and SSE events. |
| `adapters` | `Adapter[]` | Adapter instances booted from the persistence configuration. |
| `flavours` | `string[]` | The booted adapter flavours. |
| `contextFor` | `(req, res) => DecafRequestContext` | Resolves (or creates) the request context for a request. |
| `shutdown` | `() => Promise<void>` | Shuts down every booted adapter and the service registry. |

#### `DecafModuleOptions`

| Option | Type | Required | Default | Description |
|---|---|---|---|---|
| `conf` | `[Constructor<Adapter>, ConfigOf<Adapter>, ...any[], Transformer?][]` | Yes | — | Array of adapter tuples: `[AdapterClass, adapterConfig, ...args, transformer?]`. The trailing transformer (instance or constructor) maps request context fields to adapter-specific keys. If omitted, the adapter's registered `@requestToContextTransformer` is used. |
| `autoControllers` | `boolean` | Yes | — | When `true`, auto-generates CRUD controllers for all models registered to each adapter flavour. |
| `autoServices` | `boolean` | No | `false` | Accepted for parity with the Nest integration. Generated controllers always back onto `ModelService` singletons (warmed for every exposed model); this option currently has no additional effect on Express. |
| `alias` | `string` | No | — | Optional adapter alias for multi-instance scenarios. |
| `controllerExposure` | `Record<string, boolean \| string[]>` | No | — | Per-model exposure overrides. `true` exposes on all flavours; an array of flavour strings restricts exposure; `false` hides the model. When omitted, the `@expose` decorator metadata is used. |
| `controllerConfig` | `Record<string, ModelControllerFactoryConfig>` | No | — | Per-model controller factory config, merged on top of decorator-level `@controllerConfig` and `globalDefaults`. See the `for-http`/`for-nest` docs for the `ModelControllerFactoryConfig` shape (`allowStatementlessQuery`, `allowGroupingQueries`, `allowBulkStatement`, `auth`). |
| `aggregations` | `boolean` | No | `true` | When `false`, disables grouping/aggregation routes globally (`allowGroupingQueries: false`). |
| `observerOptions` | `ObserverEventsOptions` | No | — | SSE observer event configuration. See below. |
| `handlers` | `Constructor<DecafRequestHandler>[]` | No | `[]` | Request handlers executed before controller methods. Each handler implements `handle(context, req, res)`. |
| `initialization` | `() => Promise<void>` | No | — | Called once after persistence boots but before `forRoot` returns. |
| `authHandler` | `AuthHandler` | No* | — | The auth handler used to authenticate/authorize requests. Unlike the Nest integration (which supplies it through DI), on Express it is passed explicitly. *Required when `autoControllers: true` unless `allowAnonymous` is set. |
| `allowAnonymous` | `boolean` | No | `false` | Explicitly opts generated model routes into running without an `authHandler`. When `autoControllers: true` and no `authHandler` is configured, `forRoot` fails closed (throws) unless this is `true`. |

#### `ObserverEventsOptions`

| Option | Type | Default | Description |
|---|---|---|---|
| `enableObserverEvents` | `boolean` | `false` | Enables SSE stream events globally. |
| `subscriptionMode` | `boolean` | `false` | Enables explicit subscription registration (`POST /subscribe`, `POST /unsubscribe`) and per-subscriber topic filtering. Broadcast remains the default when omitted. |
| `authenticate` | `boolean` | — | Runs the registered auth handler on the SSE stream and on the subscribe/unsubscribe endpoints. A rejected stream gets the auth handler's HTTP error (e.g. 401). |
| `observerFlavours` | `any[]` | all registered | List of adapter flavours that will emit stream events. |
| `observerApiPath` | `string` | `"/events"` | SSE endpoint path. |

---

## Request pipeline

The mounted router runs, in order:

```
Request → AuthMiddleware (contextualize + authHandler.prime) → handlersMiddleware (DecafHandlerExecutor) → SSE events router (when enabled) → generated routes → DecafErrorFilter
```

The SSE events router is mounted **before** the generated model routes so a
fixed-prefix path such as `/events` cannot be shadowed by a single-segment
parametric model route.

- **`AuthMiddleware`** creates (or reuses) the request-scoped
  [`DecafRequestContext`](#request-context), populates it exactly once per
  request (default adapter flags, headers, overrides, timestamp, operation,
  IP-bound logger from `x-forwarded-for`/`x-real-ip`), and best-effort calls
  `authHandler.prime`.
- **`handlersMiddleware`** runs every registered `DecafRequestHandler` through
  `DecafHandlerExecutor`, giving each the shared request context.
- **`contextFor`** is also exposed on the returned `ExpressDecafApp` for use in
  custom middleware.

### Request context

`DecafRequestContext extends RequestContext<Request>` (from
`@decaf-ts/for-http/server`). It wraps the Express `Request`/`Response` pair so
generated controllers and auth handlers can read headers, accumulate overrides
(`put(record)`) and write pending-task hints back onto the response
(`toResponse(res)` sets the `x-pending-task` header when a task is pending).

---

## Model controllers

When `autoControllers: true`, for every booted flavour the package filters
`Adapter.models(flavour)` by exposure and generates CRUD/bulk/statement/
listBy/paginate/grouping/complex-query routes from the model's persistence
metadata, using `ModelControllerFactory` from `@decaf-ts/for-http/server`.

Exposure is controlled by:

1. `controllerExposure[modelName]` in `DecafModuleOptions` (highest priority);
2. the `@expose(...flavours)` decorator on the model (no arguments = expose on
   all flavours);
3. defaulting to **exposed** when neither is set.

Per-model controller configuration is merged in this priority order (later
wins):

1. `globalDefaults` (from `aggregations: false`);
2. `@controllerConfig(...)` decorator on the model class;
3. `controllerConfig[modelName]` in `DecafModuleOptions`.

Generated routes are mounted under the model's kebab-cased table name
(`/${toKebabCase(Model.tableName(model))}`, mirroring for-nest's per-controller
`@Controller(routePath)`), and route paths are registered with literal segments
before parameterized ones. The `path` on each route descriptor returned by
`DecafModelModule.forRoot` (and on the routes generated by
`FromModelController.create`) is **relative to that base path** (e.g. `""`,
`"bulk"`, `"find/:value"`); the full mounted URL is
`/<kebab-table-name>/<path>`. Responses use `201` for `POST`, `200` otherwise,
`204` when the handler produces no result.

Before any route is built, `forRoot` precomputes each exposed model's
kebab-cased base path and validates uniqueness: when two exposed models resolve
to the same base path (distinct table names that kebab-collapse identically),
startup fails fast with a decaf `InternalError` naming both colliding models.

### Decorators

| Decorator | Applies to | Description |
|---|---|---|
| `@expose(...flavours)` | model class | Marks the model as exposed (optionally restricted to flavours). |
| `@controllerConfig(config)` | model class | Attaches a `ModelControllerFactoryConfig` to the model. Overridable per-module. |
| `@route` / `@get` / `@post` / `@put` / `@patch` / `@delete` | methods | Re-exported from `@decaf-ts/for-http/server`. On Express these only record route metadata that the route builder discovers; unlike the Nest integration they do not register the route themselves. |
| `@Auth(model?)` | class/method | Marks the route as authenticated for the given model. |
| `@Public()` | class/method | Skips auth entirely. |
| `@RequireRoles(...roles)` | class/method | Requires the user to hold all listed roles. |
| `@RequireNamespaces(...namespaces)` | class/method | Requires the user to hold all listed namespace scopes. |
| `@SkipModelRoles()` / `@SkipModelNamespaces()` | class/method | Skips model-level role/namespace validation for the route. |

Unlike Nest, Express has no reflection layer: generated routes carry their auth
configuration explicitly into an `AuthInterceptor` instance, and the
`@Auth`/`@Public`/`@RequireRoles`/... decorators exist so custom controllers
written on top of `DecafController`/`DecafModelController` can declare the same
metadata.

### Custom controllers

Extend `DecafController` / `DecafModelController` (both exported) to build your
own Express controllers with the same persistence-resolution behaviour as the
generated ones:

```ts
import type { Request, Response } from "express";
import { DecafModelController } from "@decaf-ts/for-express";

class MyController extends DecafModelController<MyModel> {
  get class() {
    return MyModel;
  }

  async list(req: Request, res: Response) {
    const persistence = this.persistence(this.clientContext); // ModelService / Repo for MyModel
    // ...
  }
}
```

`persistence(ctx?)` resolves `Service.get` → `ModelService.getService` →
`Repository.forModel`. When an explicit context is supplied (e.g.
`this.clientContext`), the resolved repository/service is re-scoped with that
context's overrides; without it the cached instance is returned unchanged.

---

## Auth configuration

### `AuthHandler`

`@decaf-ts/for-express` re-exports `AuthHandler` only as a type alias
narrowing the base class from `@decaf-ts/for-http/server` to an Express
`Request` and `DecafRequestContext`; import the base class from
`@decaf-ts/for-http/server` (or extend `DecafAuthHandler`) to subclass it at
runtime. Concrete handlers implement the three abstract hooks
(`requestFromContext`, `extractFromRequest`, `isPublicRequest`); decaf errors
such as `AuthorizationError` import from `@decaf-ts/core`:

```ts
import type { Request } from "express";
import {
  AuthHandler,
  type AuthData,
  type AuthRequestLike,
} from "@decaf-ts/for-http/server";
import type { DecafRequestContext } from "@decaf-ts/for-express";
import { AuthorizationError } from "@decaf-ts/core";

export class MyAuthHandler extends AuthHandler<Request, DecafRequestContext> {
  constructor() {
    super();
  }

  protected requestFromContext(ctx: Request): AuthRequestLike {
    return ctx as unknown as AuthRequestLike;
  }

  protected isPublicRequest(): boolean {
    return false;
  }

  protected extractFromRequest(request: AuthRequestLike): AuthData {
    const header = request.headers?.authorization;
    const token = typeof header === "string" ? header.split(" ")[1] : undefined;
    if (!token) throw new AuthorizationError("Unauthenticated");
    return { user: token, roles: [token] };
  }
}
```

A ready-made `DecafAuthHandler` (alias `DecafRoleAuthHandler`) is included: it
reads a role string from the `Authorization: Bearer <role>` header and returns
it as both the user identifier and the single role.

The flow per request:

1. `AuthMiddleware` contextualizes the request and best-effort `prime`s the
   handler;
2. on non-public generated routes (and on SSE endpoints when
   `observerOptions.authenticate` is set), `AuthInterceptor` calls
   `authHandler.authorize(...)` with the route's model, roles and namespaces,
   then `applyTransformers()` accumulates each flavour's
   `RequestToContextTransformer` output into the context. Without an
   `authHandler` (only possible with `allowAnonymous: true`), the interceptor
   logs the unauthenticated route and skips authorization.

`forRoot` fails closed: when `autoControllers: true` and no `authHandler` is
supplied, it throws unless `allowAnonymous: true` explicitly opts the generated
routes into running unauthenticated. With `allowAnonymous: true`, no
authorization is performed on generated routes — each route logs a
`running UNAUTHENTICATED` warning and continues.

---

## SSE events

When `observerOptions.enableObserverEvents` is set, `DecafModule.forRoot`
mounts an `EventsRouter` under `observerApiPath` (default `/events`):

| Endpoint | Method | Description |
|---|---|---|
| `/events` | GET | SSE stream of all observed events, with a 15s heartbeat. |
| `/events/:model` | GET | SSE stream scoped to a model (raw event payloads). |
| `/events/subscribe` | POST | Subscription mode only: registers topics `{ topics: string[] }` for the requester fingerprint. |
| `/events/unsubscribe` | POST | Subscription mode only: removes the requester fingerprint. |

Each connection resolves a requester fingerprint
(`user:<user>:<x-correlation-id>` when authenticated, `cid:<correlation-id>`
when only the `x-correlation-id` header is present, `conn:<uuid>` otherwise)
and, in subscription mode, filters events through the in-memory
`ObserverSubscriptionRegistry`. A newer stream from the same fingerprint
supersedes the older one (the old connection is closed).

Events are written as `event: <type>` + `data: <json>` frames; payloads are
normalized to `[modelName, operation, id, serializedPayload]`.

---

## Bootstrap helper

`ExpressBootstraper` is the Express equivalent of the Nest `NestBootstraper`:
a fluent, static helper that mutates the bound `express.Application` and
returns itself for chaining.

| Method | Description |
|---|---|
| `initialize(app)` | Binds the application. Required first. |
| `enableLogger(logger?)` | Overrides the helper's logger. |
| `enableCors(origins, allowMethods?)` | Applies the `cors` middleware with an origin allow-list (or `*`). Requests without an `Origin` header are always allowed. Credentialed requests (`credentials: true`) are only enabled for an explicit origin allow-list; a wildcard (`"*"`) disables `credentials` and logs a warning, since browsers reject credentialed wildcard CORS responses. `allowMethods` defaults to `["GET", "POST", "PUT", "DELETE"]`. Disallowed origins raise a `CorsError` (`ForbiddenError`). Skipped with a warning when `cors` is not installed. |
| `useHelmet(options?)` | Applies the `helmet` middleware when installed (skipped otherwise). |
| `useRateLimit(options?)` | Applies `express-rate-limit` (defaults: 100 requests/minute) when installed (skipped otherwise). |
| `setupSwagger(options)` | Serves the OpenAPI JSON/YAML endpoints and (when `swagger-ui-express` is installed) the Swagger UI. See below. |
| `useGlobalMiddleware(...middleware)` | Registers regular Express middleware. |
| `useGlobalInterceptors(...middleware)` | Express has no interceptor concept; interceptors are registered as regular middleware. |
| `useGlobalFilters(...filters)` | Registers the terminal error handler. With no arguments, the built-in `DecafErrorFilter` is used. Must be registered after all routes. |
| `start(port?, host?, log?)` | Starts listening. `port` defaults to `process.env.PORT \|\| 3000`. |

```ts
ExpressBootstraper
  .initialize(app)
  .enableLogger()
  .enableCors(["https://app.example.com"])
  .useHelmet()
  .useRateLimit({ max: 50 })
  .setupSwagger({
    title: "My API",
    description: "My decaf Express API",
    version: "1.0.0",
    path: "api",
  })
  .useGlobalFilters()
  .start(3000, "0.0.0.0");
```

## Feature flags (`@decaf-ts/integrations/feature-flags/express`)

The Express route-gate helper lives in `@decaf-ts/integrations` (no Angular
dependencies). Its optional `@decaf-ts/for-express` peer is loaded lazily, or
supply the module explicitly through `routeGates`.

```ts
import {
  getFeatureFlagExpressStatus,
  installFeatureFlagExpressRouteGateEvaluator,
} from "@decaf-ts/integrations/feature-flags/express";

// after @decaf-ts/for-express and app/module initialization, before serving
await installFeatureFlagExpressRouteGateEvaluator();
```

- Installs a **default route-gate evaluator** backed by
  `FeatureFlagRuntime.client()`; no manual `setRouteGateEvaluator` is needed.
  Options: `client` (client or factory), `force`, and `routeGates` (an injected
  `@decaf-ts/for-express`-style module). Installation is async because the
  optional peer resolves lazily, is idempotent per module, returns the
  evaluator, and preserves an externally installed evaluator unless
  `force: true`.
- `@featureFlag`/`@featureRoute` request gates evaluate per request (`keys`,
  `match` `"any"` default or `"all"`, 404 by default, 403 via `hideAs`).
  Missing, uninitialized, or disabled keys, an unavailable runtime, or a
  throwing evaluator deny (fail closed). Plain-object evaluation contexts are
  forwarded; raw HTTP requests are not used as evaluation context.
- `getFeatureFlagExpressStatus()` returns
  `{ ready, provider, routeGate: { framework: "express", installed, source, evaluator }, checkedAt }`
  for readiness/metrics (`getFeatureFlagReadiness`).
- Auth and namespaces stay independent: stack `@auth`/`@uiguard`,
  `@namespace(...)`, and `@featureFlag(...)` in either order. `@featureAuth` is
  a deprecated metadata-only legacy alias (not auth, no combiner).

## Error handling

`DecafErrorFilter` is the Express equivalent of the Nest `DecafExceptionFilter`
— a terminal four-argument error handler that maps any thrown error onto the
decaf error contract:

- decaf `BaseError` instances pass through (their `code` is used as the HTTP status);
- `UnsupportedError` is mapped to `InternalError` with status `406`;
- non-decaf errors carrying a `status`/`statusCode` are mapped to the matching
  decaf error (401→`AuthorizationError`, 403→`ForbiddenError`, 400→
  `BadRequestError`, 409→`ConflictError`, 422→`ValidationError`, 404→
  `NotFoundError`, 429→`ToManyRequestsError`) or keep their status;
- anything else becomes an `InternalError` (500).

The response body is `{ status, error, timestamp, path, method }`, with the
error **name** instead of the message in production (`LoggedEnvironment.env ===
"production"`). Errors are logged through the request context logger, and
authorization failures are additionally logged as `FORBIDDEN` actions.

---

## OpenAPI / Swagger

`SwaggerBuilder` assembles an OpenAPI 3.0 document explicitly — Express has no
decorator-driven metadata, so paths, schemas and security schemes are added via
`addPath`/`addSchema`/`addSecurityScheme` on a `new SwaggerBuilder(app, options)`
before calling its `setupSwagger()` (or use the shorthand
`ExpressBootstraper.setupSwagger(options)` for an empty document). The builder mounts:

- `GET /<path>/api-json` — the OpenAPI JSON document (default `path` is `api`);
- `GET /<path>/api-yaml` — the same document as YAML (requires the `yaml` package, included as a dependency);
- the Swagger UI under `/<path>` when the optional `swagger-ui-express` package is installed (JSON/YAML are still served otherwise).

`SwaggerSetupOptions`: `title`, `description`, `version` (required); `path`,
`persistAuthorization` (default `true`), `assetsPath`, `faviconFilePath`,
`topbarIconFilePath`, `topbarBgColor`, `openApiJsonPath`, `openApiYamlPath`
(optional).

---

## CLI

The package ships a `for-express` binary (also available as `npm run cli`):

```bash
for-express boot [entry]   # Boot the application entrypoint (defaults to ./lib/main)
for-express version        # Print the installed version
for-express help           # Print this help
```

`boot` resolves the entry among `./lib/main.cjs`, `./lib/main.js`,
`./src/main.ts`, `./lib/app.cjs`, `./lib/app.js`, `./src/app.ts` (or uses the
explicit argument) and spawns it as a child process — so a Docker image can
keep the CLI as the single entrypoint.

---

## Overrides

The shared server overrides are owned by `@decaf-ts/for-http/server`. Importing
that entrypoint (directly or through `@decaf-ts/for-express`) applies the static
import-time contract and exposes:

- `Adapter.transformerFor(adapter|alias)` / `Adapter.flavoursToTransform()` —
  the transformer registry lookups used by the auth interceptor and the
  persistence boot;
- `Context.prototype.toResponse(res)` — writes the `x-pending-task` header when
  a pending task is attached to the context.

`@decaf-ts/for-nest` and `@decaf-ts/for-express` consume these single-owner
statics without duplicate assignments. Importing `@decaf-ts/for-express` also
applies the Express `@auth` decoration extension, registers the `Auth`
`ModelBuilder` helper in `DecoratorCategories.MODEL_BUILDER`, and registers the
package version with `Metadata.registerLibrary` (duplicate registration throws). The Express request context
keeps its own `DecafRequestContext.toResponse` override.

## FAQ / Known issues

- **Import order**: import `@decaf-ts/for-express` (the package root) before defining classes decorated with core `@auth`. `package.json#sideEffects` lists the root entry files (`./lib/esm/index.js`, `./lib/cjs/index.cjs`) plus the `decoration`, `overrides/index`, `overrides/ModelBuilderExtensions`, and `overrides/logging` modules, so bundlers such as esbuild 0.28.2 retain the package root's re-export chain and eager registration while unused exports still tree-shake. Importing the package root eagerly and idempotently registers the `@auth` framework decorator extension (`PersistenceKeys.AUTH`), the shared `@decaf-ts/for-http/server` `Adapter`/`Context` statics and HTTP log parameter registrations, and the `Auth` `ModelBuilder` helper in `DecoratorCategories.MODEL_BUILDER`; it also registers the package version with `Metadata.registerLibrary` (duplicate registration throws; `Metadata.allowReregistration` is a test/diagnostic API and is never used by the package entrypoint). No separate setup step is required, and hand-written controllers cannot fail open.
- **`DecafModule.forRoot` throws "autoControllers is enabled but no authHandler was provided"**: generated model routes fail closed. Pass an `authHandler` or explicitly set `allowAnonymous: true` to run them unauthenticated (each route logs an unauthenticated warning).
- **`autoServices` has no effect**: it is accepted for parity with `@decaf-ts/for-nest`; Express generated controllers always resolve `ModelService` singletons, which `getModuleFor(...).forRoot` warms for every exposed model.
- **`AuthorizationError` import**: it is a core error from `@decaf-ts/core`. `@decaf-ts/for-express` re-exports the auth handler/decorator surface, not the core error classes.
- **Extending `AuthHandler`**: import the base class from `@decaf-ts/for-http/server` (the `AuthHandler` export from `@decaf-ts/for-express` is a type-only alias) and implement `requestFromContext`, `extractFromRequest`, and `isPublicRequest`; the base class marks them abstract. For the built-in bearer-role flow use `DecafAuthHandler` (`DecafRoleAuthHandler` alias).
- **Instantiating `DecafAuthHandler` directly**: its inherited constructor is `protected`, so strict TypeScript rejects `new DecafAuthHandler()`. Declare a thin subclass with a public `constructor() { super(); }` (as in the setup examples above) or instantiate it through a factory.
- **`@Auth`/`@Public`/`@RequireRoles`/`@RequireNamespaces` do not auto-register routes**: on Express they write metadata/are consumed by generated route configuration; the route builder (or your custom controller) must still register the route. Generated routes pass resolved auth config explicitly to `AuthInterceptor`.
- **Duplicate kebab-cased table names fail startup**: two exposed models whose table names collapse to the same kebab base path throw an `InternalError` naming both models when `forRoot` builds their routers.
- **Error filter order**: `ExpressBootstraper.useGlobalFilters()` (or your own error handler) must be registered after `app.use(decaf.router)` and any custom routes; Express only invokes four-argument error handlers for errors raised earlier in the chain.
- **SSE path shadowing**: the events router is mounted before generated model routers so a fixed `/events` prefix is not captured by a single-segment model route.
- **Webhooks are Nest-only**: `DecafWebhookModule` lives in `@decaf-ts/for-nest/webhooks`. On Express, use the standalone `WebhookDeliveryService`/`WebhookSignatureMiddleware` from `@decaf-ts/for-http/hooks` with your own routes.
- **OpenAPI is explicit**: `SwaggerBuilder` has no decorator reflection. Assemble paths/schemas/security schemes with `addPath`/`addSchema`/`addSecurityScheme` before calling `setupSwagger()`; Swagger UI requires the optional `swagger-ui-express` package (JSON/YAML are still served without it).
- **`for-express boot` entry resolution**: with no explicit entry it uses the first existing file among `./lib/main.cjs`, `./lib/main.js`, `./src/main.ts`, `./lib/app.cjs`, `./lib/app.js`, `./src/app.ts`, then falls back to `./lib/main`.

## Coding Principles

- group similar functionality in folders (analog to namespaces but without any namespace declaration)
- one class per file;
- one interface per file (unless interface is just used as a type);
- group types as other interfaces in a types.ts file per folder;
- group constants or enums in a constants.ts file per folder;
- group decorators in a decorators.ts file per folder;
- always import from the specific file, never from a folder or index file (exceptions for dependencies on other packages);
- prefer the usage of established design patters where applicable:
  - Singleton (can be an anti-pattern. use with care);
  - factory;
  - observer;
  - strategy;
  - builder;
  - etc;


### Related

[![Readme Card](https://github-readme-stats.vercel.app/api/pin/?username=decaf-ts&repo=for-nest)](https://github.com/decaf-ts/for-nest)
[![Readme Card](https://github-readme-stats.vercel.app/api/pin/?username=decaf-ts&repo=for-http)](https://github.com/decaf-ts/for-http)


### Social

[![LinkedIn](https://img.shields.io/badge/LinkedIn-0077B5?style=for-the-badge&logo=linkedin&logoColor=white)](https://www.linkedin.com/in/TiagoVenceslau/)




#### Languages

![TypeScript](https://img.shields.io/badge/TypeScript-007ACC?style=for-the-badge&logo=typescript&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black)
![NodeJS](https://img.shields.io/badge/Node.js-43853D?style=for-the-badge&logo=node.js&logoColor=white)
![ShellScript](https://img.shields.io/badge/Shell_Script-121011?style=for-the-badge&logo=gnu-bash&logoColor=white)

## Getting help

If you have bug reports, questions or suggestions, please [create a new issue](https://github.com/decaf-ts/for-express/issues/new/choose).

## Contributing

I am grateful for any contributions made to this project. Please read [this](./workdocs/tutorials/Contributing.md) to get started.

## Supporting

The first and easiest way you can support it is by [Contributing](./workdocs/tutorials/Contributing.md). Even just finding a typo in the documentation is important.

Financial support is always welcome and helps keep both me and the project alive and healthy.

So if you can, if this project in any way. either by learning something or simply by helping you save precious time, please consider donating.

## License

This project is licensed under the [Mozilla Public License 2.0 (MPL-2.0)](./LICENSE.md).

By developers, for developers...
