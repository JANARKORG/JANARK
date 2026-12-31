import { constants } from "node:fs";
import { mkdir, open, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import {
  contentTypeForKey,
  isValidUploadKey,
  uploadsPublicUrl,
  type GetObjectResult,
  type PutObjectInput,
  type PutObjectResult,
  type StorageProvider,
} from "@/lib/object-storage/types";

/** Absolute directory for local citizen media (Docker volume in compose). */
export function localUploadsDir() {
  const fromEnv = process.env.UPLOAD_DIR?.trim();
  if (process.env.NODE_ENV === "production") {
    const publicDir = path.resolve("public");
    if (!fromEnv || !path.isAbsolute(fromEnv) || path.resolve(fromEnv) === publicDir ||
        path.resolve(fromEnv).startsWith(publicDir + path.sep)) {
      throw new Error("Production requires a private absolute UPLOAD_DIR");
    }
  }
  if (fromEnv) return path.resolve(fromEnv);
  return path.join(process.cwd(), "public", "uploads");
}

/**
 * Production uses a private directory, served only through the visibility check.
 */
export function createLocalStorageProvider(): StorageProvider {
  return {
    name: "local",

    async putObject(input: PutObjectInput): Promise<PutObjectResult> {
      if (!isValidUploadKey(input.key)) {
        throw new Error("Invalid upload key");
      }
      const dir = localUploadsDir();
      await mkdir(dir, { recursive: true });
      const filePath = path.join(dir, input.key);
      if (!filePath.startsWith(dir + path.sep)) {
        throw new Error("Invalid upload path");
      }
      await writeFile(filePath, input.body, { flag: "wx", mode: 0o600 });
      return {
        key: input.key,
        publicUrl: uploadsPublicUrl(input.key),
        contentType: input.contentType,
        size: input.body.length,
      };
    },

    async getObject(key: string): Promise<GetObjectResult | null> {
      if (!isValidUploadKey(key)) return null;
      const dir = localUploadsDir();
      const filePath = path.join(dir, key);
      if (!filePath.startsWith(dir + path.sep) && filePath !== dir) {
        return null;
      }
      const handle = await open(filePath, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK)
        .catch(() => null);
      if (!handle) return null;
      try {
        const info = await handle.stat();
        if (!info.isFile()) {
          await handle.close();
          return null;
        }
        return {
          stream: Readable.toWeb(handle.createReadStream()) as unknown as ReadableStream,
          contentType: contentTypeForKey(key),
          contentLength: info.size,
        };
      } catch (error) {
        await handle.close();
        throw error;
      }
    },

    async deleteObject(key: string): Promise<boolean> {
      if (!isValidUploadKey(key)) return false;
      const dir = localUploadsDir();
      const filePath = path.join(dir, key);
      if (!filePath.startsWith(dir + path.sep)) return false;
      try {
        await unlink(filePath);
        return true;
      } catch {
        return false;
      }
    },
  };
}
