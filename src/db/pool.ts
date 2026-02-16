import { Pool } from "pg"

let sharedPool: Pool | null = null

export function getSharedPool(): Pool {
  if (sharedPool) return sharedPool

  const isProduction = process.env.NODE_ENV === "production"
  const connectionConfig = isProduction
    ? {
        connectionString: process.env.PG_DATABASE_URL,
        ssl: {
          rejectUnauthorized: false,
        },
      }
    : {
        user: process.env.PGUSER,
        host: process.env.PGHOST,
        database: process.env.PGDATABASE,
        password: process.env.PGPASSWORD,
        port: parseInt(process.env.PGPORT || "5432", 10),
      }

  sharedPool = new Pool(connectionConfig)

  sharedPool.on("error", (err) => {
    console.error("Unexpected error on idle client", err)
  })

  return sharedPool
}

export async function closeSharedPool(): Promise<void> {
  if (sharedPool) {
    await sharedPool.end()
    sharedPool = null
  }
}
