import { Langfuse } from "langfuse";
import { config } from "../config.js";

let _langfuse: Langfuse | null = null;

export function getLangfuse(): Langfuse {
  if (!_langfuse) {
    _langfuse = new Langfuse({
      publicKey: config.langfuse.publicKey,
      secretKey: config.langfuse.secretKey,
      baseUrl: config.langfuse.host,
      flushAt: 1,
    });
  }
  return _langfuse;
}
