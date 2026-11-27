import { after } from "next/server";

/**
 * Runs `work` after the response is sent, so a slow side effect (SMTP) does
 * not hold up the caller. DOKU gives up on a notification after about five
 * seconds and logs it as failed (500), even when we answer 200 later.
 * Outside a request (tests, scripts) `after` throws, and the work is awaited
 * in place instead.
 */
export async function later(work: () => Promise<unknown>): Promise<void> {
  try {
    after(async () => {
      try {
        await work();
      } catch (e) {
        console.error("[later] deferred work failed:", e);
      }
    });
  } catch {
    await work();
  }
}
