import { PrismaClient } from "../generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

// Cloudflare Workers melarang objek I/O (socket koneksi database) dipakai
// lintas request, jadi di Workers klien dibuat per akses. Di Node (dev/test)
// klien cukup satu dan dipakai ulang.
// Env dibaca saat dipakai, bukan saat modul dimuat, karena di Workers
// process.env baru terisi ketika request masuk.

const isWorkers =
  typeof navigator !== "undefined" &&
  navigator.userAgent === "Cloudflare-Workers";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

function createClient(): PrismaClient {
  const connectionString = process.env.DATABASE_URL;

  if (!connectionString) {
    throw new Error("DATABASE_URL belum tersedia di environment runtime.");
  }

  const adapter = new PrismaPg({
    connectionString,
    connectionTimeoutMillis: 10000,
    ...(isWorkers ? { max: 1, idleTimeoutMillis: 5000 } : {}),
  });

  return new PrismaClient({ adapter });
}

function getClient(): PrismaClient {
  if (isWorkers) {
    return createClient();
  }

  globalForPrisma.prisma ??= createClient();
  return globalForPrisma.prisma;
}

const prisma = new Proxy({} as PrismaClient, {
  get(_target, prop) {
    const client = getClient();
    const value = Reflect.get(client, prop, client);
    return typeof value === "function" ? value.bind(client) : value;
  },
});

export { prisma };

export default prisma;
