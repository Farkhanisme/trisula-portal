import seed from "./global-setup";

/**
 * Prepare the E2E database before `next dev` starts.
 *
 * Playwright starts webServer plugins before `globalSetup`, and webServer
 * readiness waits for `GET /`. The homepage queries the database, so the
 * schema must exist before Next can answer. Keeping this in the webServer
 * command avoids the readiness/globalSetup deadlock.
 */
await seed();
