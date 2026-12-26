/** Tests empty their database. This refuses anything that is not a local test database. */
export function testDatabaseUrl(): string {
  const url = process.env.TEST_DATABASE_URL ?? "postgresql://poi:local-only@127.0.0.1:5432/poi_test";
  const { hostname, pathname } = new URL(url);
  if (!["localhost", "127.0.0.1", "postgres"].includes(hostname) || !pathname.includes("test")) {
    throw new Error(`Refusing to run tests on ${hostname}${pathname}. Set TEST_DATABASE_URL to a local database with "test" in its name.`);
  }
  return url;
}
