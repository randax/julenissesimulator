import { mkdir, cp, readFile, writeFile, rm } from "node:fs/promises";
await rm("dist", { recursive: true, force: true });
await mkdir("dist/server", { recursive: true });
await cp("out", "dist/client", { recursive: true });
const api = await readFile("server/leaderboard.mjs", "utf8");
const page = await readFile("out/index.html", "utf8");
await writeFile(
  "dist/server/index.js",
  api +
    `
export default {async fetch(request,env){
  const path=new URL(request.url).pathname;
  if(path==="/api/sleigh-scores")return scores(request,env.DB);
  if(path==="/")return new Response(${JSON.stringify(page)},{headers:{"Content-Type":"text/html; charset=utf-8"}});
  if(env.ASSETS)return env.ASSETS.fetch(request);
  return new Response("Not found",{status:404});
}};
`,
);
