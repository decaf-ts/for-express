import { BaseModel, column, ModelService, pk, Repository, Service, table } from "@decaf-ts/core";
import { InternalError, composed } from "@decaf-ts/db-decorators";
import { description } from "@decaf-ts/decoration";
import { model } from "@decaf-ts/decorator-validation";

import { FromModelController } from "../../src/decaf-model/FromModelController";

@table("express_helper_plain")
@model()
@description("Plain express helper model")
class ExpressPlainModel extends BaseModel {
  @pk()
  id!: string;

  @column()
  name!: string;
}

@table("express_helper_composed")
@model()
@description("Composed express helper model")
class ExpressComposedModel extends BaseModel {
  @pk()
  @composed(["code", "market"], ":")
  id!: string;

  @column()
  code!: string;

  @column()
  market!: string;
}

describe("FromModelController shared helper delegation (express)", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe("getRouteParametersFromModel", () => {
    it("derives the path, description and primary key for a plain model", () => {
      const result = FromModelController.getRouteParametersFromModel(
        ExpressPlainModel
      );
      expect(result.path).toBe(":id");
      expect(result.description).toBe("Plain express helper model");
      expect(result.getPK("abc")).toBe("abc");
      expect(Object.keys(result).sort()).toEqual([
        "description",
        "getPK",
        "path",
      ]);
    });

    it("derives composed keys and joins them with the declared separator", () => {
      const result = FromModelController.getRouteParametersFromModel(
        ExpressComposedModel
      );
      expect(result.path).toBe(":code/:market");
      expect(result.description).toBe("Composed express helper model");
      expect(result.getPK("P1", "M2")).toBe("P1:M2");
    });
  });

  describe("getPersistence", () => {
    it("resolves Service -> ModelService -> Repository in order", () => {
      const service = { kind: "service" };
      const serviceSpy = jest
        .spyOn(Service, "get")
        .mockImplementation((() => service) as any);
      const modelServiceSpy = jest.spyOn(ModelService, "getService");
      const repoSpy = jest.spyOn(Repository, "forModel");

      expect(
        FromModelController.getPersistence(ExpressPlainModel as any)
      ).toBe(service);
      expect(serviceSpy).toHaveBeenCalledWith(ExpressPlainModel);
      expect(modelServiceSpy).not.toHaveBeenCalled();
      expect(repoSpy).not.toHaveBeenCalled();
    });

    it("falls back to ModelService and then Repository", () => {
      jest.spyOn(Service, "get").mockImplementation(() => {
        throw new InternalError("no service");
      });
      const modelService = { kind: "modelService" };
      const modelServiceSpy = jest
        .spyOn(ModelService, "getService")
        .mockImplementation((() => modelService) as any);
      const repoSpy = jest.spyOn(Repository, "forModel");

      expect(
        FromModelController.getPersistence(ExpressPlainModel as any)
      ).toBe(modelService);
      expect(modelServiceSpy).toHaveBeenCalledWith(ExpressPlainModel);
      expect(repoSpy).not.toHaveBeenCalled();

      modelServiceSpy.mockImplementation(() => {
        throw new InternalError("no model service");
      });
      const repository = { kind: "repository" };
      jest
        .spyOn(Repository, "forModel")
        .mockImplementation((() => repository) as any);

      expect(
        FromModelController.getPersistence(ExpressPlainModel as any)
      ).toBe(repository);
    });
  });
});
