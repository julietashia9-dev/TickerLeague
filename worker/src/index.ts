const JOBS: Record<string, string> = {
  "0 12 * * MON": "reveal",
  "0 13 * * MON": "score",
};

export default {
  async fetch() {
    return Response.json({ ok: true, service: "league-worker" });
  },
  async scheduled(controller) {
    // Jobs are stubs until the PRD is final.
    console.log("scheduled job:", JOBS[controller.cron] ?? "unknown");
  },
} satisfies ExportedHandler<Env>;
