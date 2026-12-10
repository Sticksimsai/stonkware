// Runs the scheduler inside `next start` so one process does everything.
// Set RUN_SCHEDULER=0 if you run `npm run worker` separately.
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { freshStartFromEnv } = await import("./lib/fresh-start");
    await freshStartFromEnv().catch((e) => console.error("[fresh-start]", (e as Error).message));
    await import("./scheduler");
  }
}
