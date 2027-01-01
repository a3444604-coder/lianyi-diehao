import assert from "node:assert/strict";
import ts from "typescript";
import fs from "node:fs";
const source = fs.readFileSync(
  new URL("../src/releaseCheck.ts", import.meta.url),
  "utf8",
);
const js = ts.transpile(source, {
  target: ts.ScriptTarget.ES2022,
  module: ts.ModuleKind.ESNext,
});
const { checkRelease } = await import(
  "data:text/javascript;base64," + Buffer.from(js).toString("base64")
);
for (const [tag, expected] of [
  ["v0.10.0", true],
  ["0.9.16", true],
  ["v0.9.15", false],
  ["v0.9.9", false],
]) {
  globalThis.fetch = async () =>
    Response.json({
      tag_name: tag,
      body: "测试公告",
      html_url: "https://example.org",
    });
  const result = await checkRelease("0.9.15");
  assert.equal(result.hasUpdate, expected);
  assert(
    result.releasePageUrl.startsWith(
      "https://github.com/a3444604-coder/lianyi-diehao/releases/tag/",
    ),
  );
  if (expected) assert.equal(result.releaseNotes, "测试公告");
}
for (const value of [
  { tag_name: "v1.2.3", prerelease: true },
  { tag_name: "v2.0.0", draft: true },
  { tag_name: "invalid" },
]) {
  globalThis.fetch = async () => Response.json(value);
  await assert.rejects(() => checkRelease("0.9.15"));
}
globalThis.fetch = async () => {
  throw Error("offline");
};
await assert.rejects(() => checkRelease("0.9.15"));
console.log("8 release scenarios passed");
const app = fs.readFileSync(new URL("../src/main.ts", import.meta.url), "utf8");
const section = (from, to) =>
  app.slice(app.indexOf(from), app.indexOf(to, app.indexOf(from)));
const code =
  section(
    "async function runCheckForUpdates(",
    "async function maybeAutoCheckForUpdates(",
  ) + section("function renderUpdateModal(", "function supportsAccountProxy(");
const body = ts.transpile(code, { target: ts.ScriptTarget.ES2022 });
const mock = new Function(
  "checkRelease",
  "invoke",
  "document",
  "isLianyiPanelOpen",
  "rerenderPreservingScroll",
  "modalOverlayClass",
  "t",
  "tHtml",
  "escapeHtml",
  `
let modal={kind:"none"},busy=false,updateState={checking:false,installing:false};
const setModal=async m=>{modal=m};
${body}
return async()=>{await runCheckForUpdates(true);return modal.kind==="update"?renderUpdateModal():""};
`,
);
const translate = (s, a) => s.replace("{0}", a);
const run = () =>
  mock(
    checkRelease,
    async () => ({ currentVersion: "0.9.15" }),
    { hidden: false },
    () => false,
    () => {},
    () => "modal",
    translate,
    translate,
    (s) => s.replaceAll("<", "&lt;"),
  )();
assert.equal(await run(), "");
globalThis.fetch = async () => Response.json({ tag_name: "v0.9.15" });
assert.equal(await run(), "");
globalThis.fetch = async () =>
  Response.json({ tag_name: "v0.9.16", body: "新版说明\n<em>公告</em>" });
const html = await run();
assert(
  html.includes("更新公告") &&
    html.includes("新版说明") &&
    html.includes("&lt;em>") &&
    !html.includes("update-install-btn"),
);
console.log("Startup modal: offline, same version and newer release passed");
