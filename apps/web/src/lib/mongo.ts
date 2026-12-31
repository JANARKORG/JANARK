import { mongoCredentials } from "./production-stores";
import mongoose from "mongoose";
import { isProductionRuntime } from "@/lib/security-env";

const globalForMongo = globalThis as unknown as {
  mongoosePromise: Promise<typeof mongoose> | undefined;
  memoryServer: { getUri: () => Promise<string> | string } | undefined;
};

async function probeUri(uri: string, timeoutMs = 1500): Promise<boolean> {
  try {
    const { MongoClient } = await import("mongodb");
    const client = new MongoClient(uri, {
      ...mongoCredentials(), serverSelectionTimeoutMS: timeoutMs,
    });
    try { await client.connect(); } finally { await client.close(); }
    return true;
  } catch {
    return false;
  }
}

async function startMemoryServer(): Promise<string> {
  const { MongoMemoryServer } = await import("mongodb-memory-server");
  if (!globalForMongo.memoryServer) {
    globalForMongo.memoryServer = await MongoMemoryServer.create({
      instance: { dbName: "janark" },
    });
  }
  return globalForMongo.memoryServer.getUri();
}

async function resolveMongoUri(): Promise<string> {
  const configured = process.env.MONGODB_URI?.trim();

  if (configured) {
    if (await probeUri(configured)) return configured;
    // A temporary server would acknowledge writes that never reached the configured store.
    throw new Error("Cannot reach configured MongoDB");
  }

  if (isProductionRuntime()) {
    throw new Error("MONGODB_URI is required in production");
  }

  const defaultUri = "mongodb://127.0.0.1:27017/janark";
  if (await probeUri(defaultUri)) return defaultUri;
  return startMemoryServer();
}

export async function connectMongo() {
  if (mongoose.connection.readyState === 1) return mongoose;
  if (globalForMongo.mongoosePromise && mongoose.connection.readyState === 0) {
    // A cached resolved promise is not proof of connectivity after an outage.
    const connection = await globalForMongo.mongoosePromise;
    if (Number(connection.connection.readyState) !== 1) throw new Error("MongoDB disconnected");
    return connection;
  }
  if (!globalForMongo.mongoosePromise) {
    globalForMongo.mongoosePromise = (async () => {
      const uri = await resolveMongoUri();
      mongoose.set("strictQuery", true);
      await mongoose.connect(uri, { ...mongoCredentials(), serverSelectionTimeoutMS: 3000 });
      return mongoose;
    })().catch((err) => {
      globalForMongo.mongoosePromise = undefined;
      throw err;
    });
  }
  return globalForMongo.mongoosePromise;
}
