/**
 * @const VERSION
 * Represents the current version of the for-express module.
 * The actual version number is replaced during the build process.
 * @type {string}
 * @category Package
 */
export const VERSION = "##VERSION##";

/**
 * @const COMMIT
 * Represents the current commit hash of the module build.
 * The placeholder is replaced during the build process.
 * @type {string}
 * @category Package
 */
export const COMMIT = "##COMMIT##";

/**
 * @const FULL_VERSION
 * Represents the full version string of the module (version plus build
 * metadata). The placeholder is replaced during the build process.
 * @type {string}
 * @category Package
 */
export const FULL_VERSION = "##FULL_VERSION##";

/**
 * @const PACKAGE_NAME
 * Package identifier used to register this library's version metadata with the
 * decaf {@link Metadata} registry at import time.
 * @type {string}
 * @category Package
 */
export const PACKAGE_NAME = "##PACKAGE##";
