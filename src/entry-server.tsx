import { renderToReadableStream } from "react-dom/server";
import { Document } from "./Document";
import clientAssets from "./entry-client?assets=client";
import serverAssets from "./entry-server?assets=ssr";
import "./styles.css";

export default {
  async fetch() {
    const { entry, css } = clientAssets.merge(serverAssets);
    const html = await renderToReadableStream(<Document stylesheets={css} />, {
      bootstrapModules: entry ? [entry] : [],
    });
    return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8" } });
  },
};
