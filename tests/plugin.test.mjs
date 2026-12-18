import assert from "node:assert/strict";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import {
  DEFAULT_PANE_WIDTH,
  MIN_DESKTOP_WIDTH,
  MIN_PANE_WIDTH,
  buildGuestUrl,
  clampPaneWidth,
  classifyMutations,
  createMessages,
  isDesktopViewport,
  isGuestLocation,
  isLikelySessionMenu,
  parseSessionIdFromRowKey,
} from "../web/index.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");

test("manifest.json follows manifestVersion 2 and web-only structure", async () => {
  const manifest = JSON.parse(await readFile(path.join(ROOT, "manifest.json"), "utf8"));
  assert.equal(manifest.manifestVersion, 2);
  assert.equal(manifest.id, "dual-session");
  assert.equal(manifest.name["zh-CN"], "会话双开");
  assert.equal(manifest.web?.apiVersion, 1);
  assert.equal(manifest.desktop, undefined);
  assert.equal(manifest.backend, undefined);

  for (const rel of [manifest.icon, ...(manifest.screenshots || []), manifest.web.entry, manifest.web.style]) {
    const info = await stat(path.join(ROOT, rel));
    assert.ok(info.isFile(), `${rel} should exist`);
  }
  const iconBytes = await readFile(path.join(ROOT, manifest.icon));
  assert.ok(iconBytes.length > 0 && iconBytes.length <= 128 * 1024, "icon should be <= 128 KiB");
  assert.deepEqual([...iconBytes.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
  assert.ok(Array.isArray(manifest.screenshots) && manifest.screenshots.length === 1);
  const shotBytes = await readFile(path.join(ROOT, manifest.screenshots[0]));
  assert.ok(shotBytes.length > 0 && shotBytes.length <= 512 * 1024, "screenshot should be <= 512 KiB");
  assert.deepEqual([...shotBytes.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
});

test("parseSessionIdFromRowKey handles session, recent, and linked row keys", () => {
  assert.equal(parseSessionIdFromRowKey("session:thread-1"), "thread-1");
  assert.equal(parseSessionIdFromRowKey("recent:thread-2"), "thread-2");
  assert.equal(parseSessionIdFromRowKey("linked:ws-1:thread-3"), "thread-3");
  assert.equal(parseSessionIdFromRowKey("workspace:ws-1"), null);
  assert.equal(parseSessionIdFromRowKey("section:sec-1"), null);
  assert.equal(parseSessionIdFromRowKey(""), null);
});

test("isLikelySessionMenu accepts session menus and rejects workspace/section/dockkit menus", () => {
  const makeMenu = (labels, attrs = {}) => ({
    hasAttribute: (name) => Object.prototype.hasOwnProperty.call(attrs, name),
    querySelectorAll: () => labels.map((textContent) => ({ textContent })),
  });

  assert.equal(isLikelySessionMenu(makeMenu(["重命名", "归档", "删除会话"]), false), true);
  assert.equal(isLikelySessionMenu(makeMenu(["Rename", "Pin", "Archive"]), false), true);
  assert.equal(isLikelySessionMenu(makeMenu(["自定义项"]), true), true);
  assert.equal(
    isLikelySessionMenu(makeMenu(["重命名分组", "删除分组"]), false),
    false,
  );
  assert.equal(
    isLikelySessionMenu(makeMenu(["默认 Harness", "置顶工作区", "删除工作区"]), false),
    false,
  );
  assert.equal(
    isLikelySessionMenu(makeMenu(["Rename", "Archive"], { "data-dockkit-tab-menu": "1" }), true),
    false,
  );
});

test("viewport & pane width helpers enforce desktop-only threshold and bounds", () => {
  assert.equal(isDesktopViewport(MIN_DESKTOP_WIDTH - 1), false);
  assert.equal(isDesktopViewport(MIN_DESKTOP_WIDTH), true);
  assert.equal(isDesktopViewport(1440), true);

  assert.equal(clampPaneWidth(undefined, 1440), DEFAULT_PANE_WIDTH);
  assert.equal(clampPaneWidth(100, 1440), MIN_PANE_WIDTH);
  assert.equal(clampPaneWidth(1200, 1440), 960);
  // Narrow desktop viewport preserves minimum main workspace width
  assert.equal(clampPaneWidth(800, 1000), 520);
});

test("guest URL & detection helpers work cleanly", () => {
  const url = buildGuestUrl("http://127.0.0.1:4000/?foo=bar#section", "thr_abc123");
  const parsed = new URL(url);
  assert.equal(parsed.origin, "http://127.0.0.1:4000");
  assert.equal(parsed.searchParams.get("foo"), "bar");
  assert.equal(parsed.searchParams.get("cx_dual_side"), "1");
  assert.equal(parsed.searchParams.get("cx_dual_thread"), "thr_abc123");
  assert.equal(parsed.hash, "");

  assert.equal(isGuestLocation(parsed.search, true), true);
  assert.equal(isGuestLocation(parsed.search, false), false);
  assert.equal(isGuestLocation("?foo=bar", true), false);
});

test("createMessages returns zh-CN and English copy", () => {
  const zh = createMessages("zh-CN");
  const en = createMessages("en-US");
  assert.equal(zh.menuOpenSide, "在侧栏中打开");
  assert.equal(en.menuOpenSide, "Open in Side Pane");
});

test("style.css contains host frame shrink and guest sidebar hide rules", async () => {
  const css = await readFile(path.join(ROOT, "web/style.css"), "utf8");
  assert.match(css, /html\[data-cx-dual-session-open="1"\]\s+\[data-cx-region="app"\]/);
  assert.match(css, /html\[data-cx-dual-session-guest="1"\]\s+\[data-cx-region="app"\]/);
  assert.match(css, /\[data-cx-region="sidebar"\]/);
  assert.match(css, /\[data-conversation-header-corner\]/);
  assert.match(css, /\[data-sidebar-right-expand\]/);
});

test("classifyMutations skips unrelated DOM churn and narrow viewports while catching menus and rows", () => {
  const makeEl = ({ matches = () => false, querySelector = () => null, closest = () => null } = {}) => ({
    nodeType: 1,
    matches,
    querySelector,
    closest,
  });

  const plainDiv = makeEl();
  const menuEl = makeEl({ matches: (sel) => sel === '[role="menu"]' });
  const rowEl = makeEl({ matches: (sel) => sel === '[role="treeitem"][data-row-key]' });

  // Narrow viewport with nothing mounted short-circuits immediately.
  assert.deepEqual(
    classifyMutations(
      [{ type: "childList", target: plainDiv, addedNodes: [menuEl], removedNodes: [] }],
      { isDesktop: false, paneOpen: false, hasMountedBadges: false, hasMountedMenus: false },
    ),
    { rows: false, menus: false },
  );

  // Unrelated chat/drawer mutations on desktop with pane closed schedule no work.
  assert.deepEqual(
    classifyMutations(
      [{ type: "childList", target: plainDiv, addedNodes: [plainDiv], removedNodes: [] }],
      { isDesktop: true, paneOpen: false, hasMountedBadges: false, hasMountedMenus: false },
    ),
    { rows: false, menus: false },
  );

  // Menu insertion or aria-expanded change triggers menu sync only.
  assert.deepEqual(
    classifyMutations(
      [{ type: "childList", target: plainDiv, addedNodes: [menuEl], removedNodes: [] }],
      { isDesktop: true, paneOpen: false, hasMountedBadges: false, hasMountedMenus: false },
    ),
    { rows: false, menus: true },
  );
  assert.deepEqual(
    classifyMutations([{ type: "attributes", attributeName: "aria-expanded", target: plainDiv }], {
      isDesktop: true,
      paneOpen: false,
      hasMountedBadges: false,
      hasMountedMenus: false,
    }),
    { rows: false, menus: true },
  );

  // Row mutations trigger row sync when side pane is open or badges are mounted.
  assert.deepEqual(
    classifyMutations(
      [{ type: "childList", target: plainDiv, addedNodes: [rowEl], removedNodes: [] }],
      { isDesktop: true, paneOpen: true, hasMountedBadges: false, hasMountedMenus: false },
    ),
    { rows: true, menus: false },
  );
  assert.deepEqual(
    classifyMutations([{ type: "attributes", attributeName: "data-row-key", target: rowEl }], {
      isDesktop: true,
      paneOpen: false,
      hasMountedBadges: true,
      hasMountedMenus: false,
    }),
    { rows: true, menus: false },
  );
});
