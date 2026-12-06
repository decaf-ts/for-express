import fs from "node:fs";
import path from "node:path";
import {
  appendRouteGate,
  evaluateRequestRouteGates,
  routeGatesFor,
  type RouteGateMetadata,
} from "@decaf-ts/for-http/server";

import {
  gatedHandlers,
  getRouteGateEvaluator,
  routeGateEvaluatorFromClient,
  routeGateMiddleware,
  setRouteGateEvaluator,
} from "../../src/route-gates";

/**
 * @summary Express route-gate middleware and helpers (SAA-2432 C3, §7.8 RG4,
 * RG5, RG6, RG13, RG14).
 * @description Drives `routeGateMiddleware` / `gatedHandlers` with the same
 * gate metadata the `@featureFlag` / `@featureRoute` decorators emit. The
 * decorator-side metadata contract lives in `@decaf-ts/integrations`; this
 * suite owns the Express enforcement path.
 */

function requestGate(
  keys: string[],
  overrides: Partial<RouteGateMetadata> = {}
): RouteGateMetadata {
  return {
    keys,
    match: "any",
    phase: "request",
    hideAs: 404,
    source: "controller",
    ...overrides,
  };
}

function fakeResponse() {
  const res: any = {
    headersSent: false,
    end: jest.fn(() => res),
  };
  res.status = jest.fn((code: number) => {
    res.statusCode = code;
    return res;
  });
  return res;
}

function requestWith(body: Record<string, unknown> = {}) {
  return { headers: {}, method: "GET", path: "/manual", body };
}

describe("for-express route gates (SAA-2432 C3)", () => {
  beforeEach(() => setRouteGateEvaluator(undefined));
  afterEach(() => {
    setRouteGateEvaluator(undefined);
    jest.restoreAllMocks();
  });

  describe("evaluator registry", () => {
    it("stores and clears the app-injected evaluator", () => {
      expect(getRouteGateEvaluator()).toBeUndefined();
      const evaluator = () => true;
      setRouteGateEvaluator(evaluator);
      expect(getRouteGateEvaluator()).toBe(evaluator);
      setRouteGateEvaluator(undefined);
      expect(getRouteGateEvaluator()).toBeUndefined();
    });

    it("adapts an OpenFeature-shaped client with any/all matching", () => {
      const evaluator = routeGateEvaluatorFromClient({
        getBooleanValue: (key: string) => key === "beta",
      });
      const context = { phase: "request" as const };
      expect(
        evaluator(requestGate(["alpha", "beta"], { match: "any" }), context)
      ).toBe(true);
      expect(
        evaluator(requestGate(["alpha", "beta"], { match: "all" }), context)
      ).toBe(false);
      expect(
        evaluator(requestGate(["beta"], { match: "all" }), context)
      ).toBe(true);
    });
  });

  describe("routeGateMiddleware", () => {
    it("RG4: denies with 404 by default and 403 when configured", async () => {
      setRouteGateEvaluator(() => false);

      const defaultRes = fakeResponse();
      const defaultNext = jest.fn();
      await routeGateMiddleware([requestGate(["alpha"])])(
        requestWith(),
        defaultRes,
        defaultNext
      );
      expect(defaultRes.status).toHaveBeenCalledWith(404);
      expect(defaultRes.end).toHaveBeenCalled();
      expect(defaultNext).not.toHaveBeenCalled();

      const forbiddenRes = fakeResponse();
      const forbiddenNext = jest.fn();
      await routeGateMiddleware([requestGate(["alpha"], { hideAs: 403 })])(
        requestWith(),
        forbiddenRes,
        forbiddenNext
      );
      expect(forbiddenRes.status).toHaveBeenCalledWith(403);
      expect(forbiddenNext).not.toHaveBeenCalled();
    });

    it("calls next when the evaluator allows the request", async () => {
      setRouteGateEvaluator(() => true);
      const res = fakeResponse();
      const next = jest.fn();
      await routeGateMiddleware([requestGate(["alpha"])])(
        requestWith(),
        res,
        next
      );
      expect(next).toHaveBeenCalledTimes(1);
      expect(res.status).not.toHaveBeenCalled();
    });

    it("RG5: a throwing evaluator fails closed and never calls next", async () => {
      setRouteGateEvaluator(() => {
        throw new Error("provider exploded");
      });
      const res = fakeResponse();
      const next = jest.fn();
      await routeGateMiddleware([requestGate(["alpha"])])(
        requestWith(),
        res,
        next
      );
      expect(res.status).toHaveBeenCalledWith(404);
      expect(res.end).toHaveBeenCalled();
      expect(next).not.toHaveBeenCalled();
    });

    it("fails closed when no evaluator is registered", async () => {
      const res = fakeResponse();
      const next = jest.fn();
      await routeGateMiddleware([requestGate(["alpha"])])(
        requestWith(),
        res,
        next
      );
      expect(res.status).toHaveBeenCalledWith(404);
      expect(next).not.toHaveBeenCalled();
    });

    it("logs route.gate.denied without the request body", async () => {
      setRouteGateEvaluator(() => false);
      const warn = jest
        .spyOn(console, "warn")
        .mockImplementation(() => undefined);
      const res = fakeResponse();
      await routeGateMiddleware([requestGate(["alpha"])])(
        requestWith({ secret: "do-not-log" }),
        res,
        jest.fn()
      );

      expect(warn).toHaveBeenCalled();
      const output = warn.mock.calls.map((call) => String(call[0])).join("\n");
      expect(output).toContain("route.gate.denied");
      expect(output).toContain("alpha");
      expect(output).not.toContain("do-not-log");
    });
  });

  describe("gatedHandlers", () => {
    it("RG6: returns the bare handler when there are no request gates", () => {
      class Ungated {
        list() {
          return "ok";
        }
      }
      const handler = jest.fn();
      expect(gatedHandlers(handler as any, Ungated, "list")).toEqual([handler]);
    });

    it("RG6: prefixes the request-gate middleware when gates exist", () => {
      class Gated {
        list() {
          return "ok";
        }
      }
      appendRouteGate(Gated, requestGate(["alpha"]));
      appendRouteGate(Gated, requestGate(["beta"]), "list");

      const handler = jest.fn();
      const handlers = gatedHandlers(handler as any, Gated, "list");
      expect(handlers).toHaveLength(2);
      expect(handlers[0]).not.toBe(handler);
      expect(handlers[1]).toBe(handler);
      expect(routeGatesFor(Gated, "list")).toHaveLength(2);
    });

    it("only counts request-phase gates", () => {
      class BootstrapOnly {
        list() {
          return "ok";
        }
      }
      appendRouteGate(
        BootstrapOnly,
        requestGate(["alpha"], { phase: "bootstrap" })
      );
      const handler = jest.fn();
      expect(gatedHandlers(handler as any, BootstrapOnly, "list")).toEqual([
        handler,
      ]);
    });
  });

  describe("RG13 shared decision parity", () => {
    it("uses the shared for-http decision for the same gate and client", async () => {
      const values = { alpha: false };
      const client = {
        getBooleanValue: (key: string) => values[key as "alpha"] === true,
      };
      const evaluator = routeGateEvaluatorFromClient(client);
      setRouteGateEvaluator(evaluator);

      const gate = requestGate(["alpha"], { hideAs: 403 });
      const sharedDenied = await evaluateRequestRouteGates(
        [gate],
        { method: "GET", route: { method: "GET", path: "/manual" } },
        evaluator
      );
      expect(sharedDenied).toEqual({ allowed: false, hideAs: 403 });

      const denied = fakeResponse();
      await routeGateMiddleware([gate])(requestWith(), denied, jest.fn());
      expect(denied.status).toHaveBeenCalledWith(sharedDenied.hideAs);

      values.alpha = true;
      const sharedAllowed = await evaluateRequestRouteGates(
        [gate],
        { method: "GET", route: { method: "GET", path: "/manual" } },
        evaluator
      );
      expect(sharedAllowed.allowed).toBe(true);

      const allowed = fakeResponse();
      const next = jest.fn();
      await routeGateMiddleware([gate])(requestWith(), allowed, next);
      expect(next).toHaveBeenCalledTimes(1);
      expect(allowed.status).not.toHaveBeenCalled();
    });
  });

  describe("RG14 adapter isolation", () => {
    it("for-express source does not import @decaf-ts/integrations", () => {
      const offenders = scanForImport(
        path.resolve(__dirname, "../../src"),
        "@decaf-ts/integrations"
      );
      expect(offenders).toEqual([]);
    });
  });
});

function scanForImport(dir: string, moduleName: string): string[] {
  const hits: string[] = [];
  const pattern = new RegExp(
    `(?:from\\s*|require\\(\\s*|import\\(\\s*)["']${moduleName.replace(
      /[.*+?^${}()|[\]\\]/g,
      "\\$&"
    )}["']`
  );
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      hits.push(...scanForImport(full, moduleName));
    } else if (entry.isFile() && /\.(ts|tsx|js|mjs|cjs)$/.test(entry.name)) {
      const content = fs.readFileSync(full, "utf8");
      if (pattern.test(content)) hits.push(full);
    }
  }
  return hits;
}
