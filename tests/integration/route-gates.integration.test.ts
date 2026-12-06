import request from "supertest";
import express from "express";
import { uses } from "@decaf-ts/decoration";
import { column, pk, table } from "@decaf-ts/core";
import { RamFlavour } from "@decaf-ts/core/ram";
import { Model, model, type ModelArg } from "@decaf-ts/decorator-validation";
import {
  appendRouteGate,
  type RouteGateMetadata,
} from "@decaf-ts/for-http/server";

import { buildApp, type BuiltApp } from "../e2e/fakes/app";
import {
  gatedHandlers,
  routeGateEvaluatorFromClient,
  setRouteGateEvaluator,
} from "../../src";

/**
 * @summary End-to-end Express enforcement of request/boot route gates
 * (SAA-2432 C3, §7.8 RG4, RG5, RG6, RG10, RG12).
 * @description Builds a real `DecafModule.forRoot` Express app over RAM with a
 * mutable fake flag client and proves: request gates deny 404 (403 when
 * configured) and flip per request, bootstrap gates remove the route before
 * registration, and hand-written routes use `gatedHandlers` to enforce the
 * same gate.
 */

jest.setTimeout(180000);

const flags: Record<string, boolean> = {};

function registerEvaluator(): void {
  setRouteGateEvaluator(
    routeGateEvaluatorFromClient({
      getBooleanValue: (key: string) => flags[key] === true,
    })
  );
}

function requestGate(
  keys: string[],
  overrides: Partial<RouteGateMetadata> = {}
): RouteGateMetadata {
  return {
    keys,
    match: "any",
    phase: "request",
    hideAs: 404,
    source: "model",
    ...overrides,
  };
}

function bootstrapGate(
  keys: string[],
  overrides: Partial<RouteGateMetadata> = {}
): RouteGateMetadata {
  return {
    keys,
    match: "any",
    phase: "bootstrap",
    hideAs: 404,
    source: "model",
    ...overrides,
  };
}

@uses(RamFlavour)
@table("rg-express-request")
@model()
class ExpressRequestModel extends Model {
  @pk({ type: String, generated: false })
  id!: string;

  @column()
  name!: string;

  constructor(arg?: ModelArg<ExpressRequestModel>) {
    super(arg);
  }
}
appendRouteGate(
  ExpressRequestModel,
  requestGate(["feature.request"], { source: "model" })
);

@uses(RamFlavour)
@table("rg-express-forbidden")
@model()
class ExpressForbiddenModel extends Model {
  @pk({ type: String, generated: false })
  id!: string;

  @column()
  name!: string;

  constructor(arg?: ModelArg<ExpressForbiddenModel>) {
    super(arg);
  }
}
appendRouteGate(
  ExpressForbiddenModel,
  requestGate(["feature.forbidden"], { source: "model", hideAs: 403 })
);

@uses(RamFlavour)
@table("rg-express-bootstrap")
@model()
class ExpressBootstrapModel extends Model {
  @pk({ type: String, generated: false })
  id!: string;

  @column()
  name!: string;

  constructor(arg?: ModelArg<ExpressBootstrapModel>) {
    super(arg);
  }
}
appendRouteGate(
  ExpressBootstrapModel,
  bootstrapGate(["feature.bootstrap"], { source: "model" })
);

function resetFlags(): void {
  flags["feature.request"] = false;
  flags["feature.forbidden"] = false;
  flags["feature.bootstrap"] = false;
  flags["feature.manual"] = false;
}

describe("for-express route gates integration (SAA-2432 C3)", () => {
  afterEach(() => setRouteGateEvaluator(undefined));

  describe("request gates and bootstrap gate off", () => {
    let built: BuiltApp;

    beforeAll(async () => {
      resetFlags();
      registerEvaluator();
      built = await buildApp();
    });

    beforeEach(() => {
      resetFlags();
      registerEvaluator();
    });

    afterAll(async () => {
      await built?.decaf?.shutdown?.();
    });

    it("RG4/RG10: request gate denies 404 and flips per request", async () => {
      const denied = await request(built.app)
        .post("/rg-express-request")
        .send({ id: "r1", name: "denied" });
      expect(denied.status).toBe(404);

      flags["feature.request"] = true;
      const allowed = await request(built.app)
        .post("/rg-express-request")
        .send({ id: "r2", name: "allowed" });
      expect(allowed.status).toBe(201);

      flags["feature.request"] = false;
      const deniedAgain = await request(built.app)
        .post("/rg-express-request")
        .send({ id: "r3", name: "denied again" });
      expect(deniedAgain.status).toBe(404);
      expect(built.decaf.flavours).toContain("ram");
    });

    it("RG4: hideAs 403 returns Forbidden while the route stays registered", async () => {
      const denied = await request(built.app)
        .post("/rg-express-forbidden")
        .send({ id: "f1", name: "denied" });
      expect(denied.status).toBe(403);

      flags["feature.forbidden"] = true;
      const allowed = await request(built.app)
        .post("/rg-express-forbidden")
        .send({ id: "f2", name: "allowed" });
      expect(allowed.status).toBe(201);
      flags["feature.forbidden"] = false;
    });

    it("RG12: a bootstrap-denied route is never mounted", async () => {
      const denied = await request(built.app)
        .post("/rg-express-bootstrap")
        .send({ id: "b1", name: "blocked" });
      expect(denied.status).toBe(404);

      // Flipping the flag does not re-register a route (no restart).
      flags["feature.bootstrap"] = true;
      const stillDenied = await request(built.app)
        .post("/rg-express-bootstrap")
        .send({ id: "b2", name: "still blocked" });
      expect(stillDenied.status).toBe(404);
      flags["feature.bootstrap"] = false;
    });
  });

  describe("bootstrap gate on", () => {
    let built: BuiltApp;

    beforeAll(async () => {
      resetFlags();
      flags["feature.bootstrap"] = true;
      registerEvaluator();
      built = await buildApp();
    });

    beforeEach(() => {
      flags["feature.bootstrap"] = true;
      registerEvaluator();
    });

    afterAll(async () => {
      await built?.decaf?.shutdown?.();
      registerEvaluator();
    });

    it("mounts the route when the bootstrap flag is on at startup", async () => {
      const allowed = await request(built.app)
        .post("/rg-express-bootstrap")
        .send({ id: "b3", name: "present" });
      expect(allowed.status).toBe(201);
      flags["feature.bootstrap"] = false;
    });
  });

  describe("RG6: hand-written route via gatedHandlers", () => {
    let app: express.Express;
    const handler = jest.fn((_req: any, res: any) => {
      res.status(200).json({ ok: true });
      return res;
    });

    class ManualController {
      list() {
        return "ok";
      }
    }

    class ForbiddenManualController {
      list() {
        return "ok";
      }
    }

    beforeAll(() => {
      appendRouteGate(
        ManualController,
        requestGate(["feature.manual"], { source: "controller" })
      );
      appendRouteGate(
        ForbiddenManualController,
        requestGate(["feature.manual.forbidden"], {
          source: "controller",
          hideAs: 403,
        })
      );

      app = express();
      app.use(express.json());
      app.get(
        "/manual",
        ...gatedHandlers(handler as any, ManualController, "list")
      );
      app.get(
        "/manual-forbidden",
        ...gatedHandlers(handler as any, ForbiddenManualController, "list")
      );
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      app.use((_err: any, _req: any, res: any, _next: any) => {
        res.status(500).json({ ok: false });
      });
    });

    beforeEach(() => {
      resetFlags();
      handler.mockClear();
      registerEvaluator();
    });

    afterEach(() => setRouteGateEvaluator(undefined));

    it("denies with 404 and never invokes the handler", async () => {
      const response = await request(app).get("/manual");
      expect(response.status).toBe(404);
      expect(handler).not.toHaveBeenCalled();
    });

    it("allows and invokes the handler when the flag is on", async () => {
      flags["feature.manual"] = true;
      const response = await request(app).get("/manual");
      expect(response.status).toBe(200);
      expect(response.body).toEqual({ ok: true });
      expect(handler).toHaveBeenCalledTimes(1);
    });

    it("honours hideAs 403 for a custom route", async () => {
      const response = await request(app).get("/manual-forbidden");
      expect(response.status).toBe(403);
      expect(handler).not.toHaveBeenCalled();
    });

    it("RG5: a throwing evaluator fails closed and skips the handler", async () => {
      setRouteGateEvaluator(() => {
        throw new Error("provider exploded");
      });
      const response = await request(app).get("/manual");
      expect(response.status).toBe(404);
      expect(handler).not.toHaveBeenCalled();
    });
  });
});
