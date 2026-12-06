/**
 * @module for-express/route-gates
 * @summary Request-phase feature-flag route gates for Express.
 * @description Express has no global decorator-driven guard. This module exposes
 * a `routeGateMiddleware` for generated routes, a `gatedHandlers` helper for
 * hand-written routes, and an application-injectable evaluator. `for-express`
 * never imports `@decaf-ts/integrations`; the application that owns the
 * feature-flag client registers the evaluator once (see
 * {@link setRouteGateEvaluator}).
 *
 * Enforced contract:
 * - Only `request`-phase gates are evaluated per request; `bootstrap`-phase
 *   gates are evaluated by the generated-route builder (or by the caller of
 *   `gatedHandlers`) before a route is registered.
 * - A denial responds with `decision.hideAs` (`404` by default, `403` when a
 *   gate opts in). A throwing evaluator fails closed.
 * - With no gates, no middleware is attached (no per-request cost).
 * - `route.gate.denied` is logged with the gate key, path, method, and reason;
 *   the request body is never logged.
 * @category Route Gates
 */
import type { RequestHandler } from "express";
import { Logging } from "@decaf-ts/logging";
import {
  evaluateRequestRouteGates,
  routeGatesFor,
  type RouteGateEvaluator,
  type RouteGateMetadata,
} from "@decaf-ts/for-http/server";

/**
 * Structural subset of an OpenFeature-shaped client used to evaluate a gate.
 * @category Route Gates
 */
export type RouteGateFlagClient = {
  getBooleanValue: (
    key: string,
    defaultValue?: boolean,
    context?: unknown
  ) => boolean;
};

const log = Logging.for("for-express/route-gates");

let currentEvaluator: RouteGateEvaluator | undefined;

/**
 * @summary Registers the process-wide route-gate evaluator.
 * @description Pass `undefined` to clear it (mainly for tests). Until an
 * evaluator is registered, a gate that requires evaluation fails closed.
 * @param {RouteGateEvaluator} [evaluator] - Evaluator backed by the app's
 * feature-flag client.
 * @category Route Gates
 */
export function setRouteGateEvaluator(
  evaluator: RouteGateEvaluator | undefined
): void {
  currentEvaluator = evaluator;
}

/**
 * @summary Returns the registered evaluator, if any.
 * @return {RouteGateEvaluator | undefined} The active evaluator.
 * @category Route Gates
 */
export function getRouteGateEvaluator(): RouteGateEvaluator | undefined {
  return currentEvaluator;
}

/**
 * @summary Adapts an OpenFeature-shaped client to a {@link RouteGateEvaluator}.
 * @description Applies the gate's `match` (`any`/`all`) over its `keys` through
 * `client.getBooleanValue`, matching the decorator-side `ruleMatches`
 * semantics without importing the integrations package.
 * @param {RouteGateFlagClient} client - Feature-flag client owned by the app.
 * @return {RouteGateEvaluator} A gate evaluator bound to that client.
 * @category Route Gates
 */
export function routeGateEvaluatorFromClient(
  client: RouteGateFlagClient
): RouteGateEvaluator {
  return (gate: RouteGateMetadata, context) => {
    const evaluationContext = context.context ?? context.request;
    const values = gate.keys.map((key) =>
      client.getBooleanValue(key, false, evaluationContext)
    );
    if (values.length === 0) return true;
    return gate.match === "all" ? values.every(Boolean) : values.some(Boolean);
  };
}

/**
 * @summary Middleware that enforces request-phase route gates.
 * @description Evaluates the supplied gates through the shared
 * `for-http/server` evaluator. On denial it ends the response with the gate's
 * status and never invokes the wrapped handler.
 * @param {RouteGateMetadata[]} gates - Request-phase gates for the route.
 * @param {object} [meta] - Controller/method/route metadata for evaluation and
 * logging.
 * @return {RequestHandler} An Express middleware.
 * @category Route Gates
 */
export function routeGateMiddleware(
  gates: RouteGateMetadata[],
  meta: {
    controller?: object;
    method?: string;
    route?: { method: string; path: string; operation?: string };
  } = {}
): RequestHandler {
  return async (req, res, next) => {
    const decision = await evaluateRequestRouteGates(
      gates,
      {
        controller: meta.controller,
        method: meta.method,
        route: meta.route,
        request: req,
        response: res,
      },
      getRouteGateEvaluator() ?? (() => false)
    );

    if (decision.allowed) return next();

    const gateId = gates
      .filter((gate) => gate.phase === "request")
      .map((gate) => gate.keys.join("+"))
      .join(",");
    log.warn(
      `route.gate.denied ${JSON.stringify({
        gateId,
        route: meta.route?.path ?? req.path,
        method: meta.method,
        httpMethod: meta.route?.method ?? req.method,
        reason: decision.hideAs === 403 ? "forbidden" : "not_found",
      })}`
    );
    return res.status(decision.hideAs).end();
  };
}

/**
 * @summary Wraps a hand-written handler with its controller/method request
 * gates.
 * @description Reads request-phase gates from the controller class and method;
 * when none exist the original handler is returned unchanged (no overhead).
 * @param {RequestHandler} handler - The route handler.
 * @param {object} [controller] - The controller class/instance carrying gates.
 * @param {string} [method] - The method name carrying gates.
 * @return {RequestHandler[]} `[gateMiddleware, handler]` or `[handler]`.
 * @category Route Gates
 */
export function gatedHandlers(
  handler: RequestHandler,
  controller?: object,
  method?: string
): RequestHandler[] {
  const gates = routeGatesFor(controller, method).filter(
    (gate) => gate.phase === "request"
  );
  return gates.length
    ? [routeGateMiddleware(gates, { controller, method }), handler]
    : [handler];
}
