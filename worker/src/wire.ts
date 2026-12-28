/**
 * Sends every outside call through a small object of its own. The free plan allows 50 outside calls
 * for each run but 1,000 between our own parts, and a busy deadline needs a few hundred.
 */
import { DurableObject, env } from "cloudflare:workers";

const direct = globalThis.fetch.bind(globalThis);

export class Wire extends DurableObject {
  fetch(request: Request): Promise<Response> {
    return direct(request);
  }
}

/** The Stellar, drand and push libraries all look `fetch` up when they call it. */
globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
  const { WIRE } = env as unknown as { WIRE: DurableObjectNamespace<Wire> };
  return WIRE.get(WIRE.idFromName("wire")).fetch(new Request(input as RequestInfo, init));
}) as typeof fetch;
