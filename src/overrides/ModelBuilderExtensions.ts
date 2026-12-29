/**
 * @description Express `Auth` ModelBuilder helper registration
 * @summary Adds Express auth class-decorator support to {@link ModelBuilder}
 * and registers the helper in the shared `Metadata` `MODEL_BUILDER` category at
 * import time so it is discovered automatically by `ModelBuilder`.
 * `package.json#sideEffects` lists this module as an import-time registration
 * entry.
 * @memberOf module:for-express
 */
import "@decaf-ts/decorator-validation";
import type { Constructor } from "@decaf-ts/decoration";
import { DecoratorCategories, Metadata } from "@decaf-ts/decoration";
import { Auth } from "../decaf-model/decorators/decorators";

declare module "@decaf-ts/decorator-validation" {
  export interface ModelBuilder<M> {
    Auth(model: string | Constructor): ModelBuilder<M>;
  }
}

const builderAuth = function (
  this: any,
  model: string | Constructor
) {
  return this.decorateClass(Auth(model));
};

Metadata.registerDecorator(
  DecoratorCategories.MODEL_BUILDER,
  "Auth",
  builderAuth
);
