import { splitMoney } from "./calc";

addEventListener("message", ({ data }: MessageEvent<Parameters<typeof splitMoney>>) => {
  postMessage(splitMoney(...data));
});
