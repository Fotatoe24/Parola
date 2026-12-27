// Copy to app/api/health/route.ts in each monitored Next.js app (spec section 4).
// Also exclude /api/health from any auth middleware, or the check sees a redirect.

export const dynamic = "force-dynamic";
export const revalidate = 0;

const HEADERS = { "Cache-Control": "no-store" };
const DB_TIMEOUT_MS = 5000;

// Replace with ONE small, read-only query against the app's main database.
// Supabase example:
//   const { error } = await supabase.from("some_table").select("id").limit(1);
//   if (error) throw error;
// Prisma example:
//   await prisma.$queryRaw`select 1`;
async function pingDatabase(): Promise<void> {
  throw new Error("pingDatabase not implemented");
}

export async function GET() {
  try {
    await Promise.race([
      pingDatabase(),
      new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), DB_TIMEOUT_MS)),
    ]);
    return Response.json({ status: "ok" }, { status: 200, headers: HEADERS });
  } catch {
    // Never expose the error itself
    return Response.json({ status: "error" }, { status: 503, headers: HEADERS });
  }
}
