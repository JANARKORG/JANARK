import { lstatSync, readFileSync, realpathSync } from "node:fs";
import { dirname, isAbsolute, resolve, sep } from "node:path";
import { MongoClient } from "mongodb";

function privateFile(path: string, directory = false) {
  const info = lstatSync(path);
  if (directory ? !info.isDirectory() : !info.isFile() || info.nlink !== 1) {
    throw new Error("Store must use a dedicated path");
  }
  if ((info.mode & 0o077) || (process.getuid && info.uid !== process.getuid())) {
    throw new Error("Store must be private to the service user");
  }
}

export function assertPrivateSqlite(url: string | undefined) {
  if (!url?.startsWith("file:/") || /[?#%]/.test(url)) throw new Error("Absolute SQLite path required");
  const file = url.slice(5);
  const path = realpathSync(file);
  const pub = resolve("public");
  if (path !== resolve(file) || path.startsWith(pub + sep) || !lstatSync(path).size) {
    throw new Error("Private provisioned SQLite database required");
  }
  privateFile(dirname(path), true);
  privateFile(path);
  for (const suffix of ["-wal", "-shm", "-journal"]) {
    try { privateFile(path + suffix); } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
  }
}

// The Compose password is mounted separately. Never put it in the URI or logs.
export function mongoCredentials() {
  const path = process.env.MONGO_APP_PASSWORD_FILE;
  if (!path) return {};
  if (!isAbsolute(path)) throw new Error("Absolute secret path required");
  const password = readFileSync(path, "utf8").trim();
  if (password.length < 24) throw new Error("Invalid MongoDB service password");
  return { auth: { username: "janark_app", password } };
}

export function assertMongoConfig(uri: string | undefined) {
  try {
    if (!uri || process.env.NODE_TLS_REJECT_UNAUTHORIZED === "0") throw new Error();
    // Parse with the same driver used for connections. This does not contact the server.
    const { options } = new MongoClient(uri, mongoCredentials());
    const auth = options.credentials;
    if (!options.tls || options.rejectUnauthorized === false || options.tlsInsecure || options.checkServerIdentity ||
        options.tlsAllowInvalidCertificates || options.tlsAllowInvalidHostnames ||
        !auth?.username || !auth.password || auth.source !== options.dbName ||
        ["admin", "local", "config", "test"].includes(options.dbName) ||
        ["root", "admin"].includes(auth.username.toLowerCase())) throw new Error();
  } catch {
    throw new Error("MongoDB requires verified TLS and database-scoped service credentials");
  }
}

export function assertProductionStores() {
  if (process.env.NODE_ENV !== "production") return;
  process.umask(0o077);
  assertPrivateSqlite(process.env.DATABASE_URL);
  assertMongoConfig(process.env.MONGODB_URI);
}
