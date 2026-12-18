const EXTENSION_ID = "dual-session";
const CHANNEL = "cx-dual-session";
const SIDE_PANE_PARAM = "cx_dual_side";
const SIDE_THREAD_PARAM = "cx_dual_thread";

const MENU_ITEM_ATTR = "data-cx-ds-menuitem";
const ROW_BADGE_ATTR = "data-cx-ds-row-badge";
const HOST_OPEN_ATTR = "data-cx-dual-session-open";
const GUEST_ATTR = "data-cx-dual-session-guest";
const PANE_WIDTH_VAR = "--cx-ds-pane-width";

const SESSION_ROW_SELECTOR = '[role="treeitem"][data-row-key]';

export const MIN_DESKTOP_WIDTH = 960;
export const MIN_PANE_WIDTH = 340;
export const MAX_PANE_WIDTH = 960;
export const DEFAULT_PANE_WIDTH = 480;
export const MIN_MAIN_WIDTH = 480;

export function parseSessionIdFromRowKey(rowKey) {
  if (typeof rowKey !== "string" || !rowKey) return null;
  if (rowKey.startsWith("session:")) {
    return rowKey.slice("session:".length) || null;
  }
  if (rowKey.startsWith("recent:")) {
    return rowKey.slice("recent:".length) || null;
  }
  if (rowKey.startsWith("linked:")) {
    const lastColon = rowKey.lastIndexOf(":");
    if (lastColon > "linked:".length) {
      return rowKey.slice(lastColon + 1) || null;
    }
  }
  return null;
}

export function isLikelySessionMenu(menu, hasConfirmedTrigger) {
  if (!menu) return false;
  if (menu.hasAttribute?.("data-dockkit-tab-menu")) return false;
  const items = [...menu.querySelectorAll('[role="menuitem"]')];
  if (items.length === 0) return false;
  if (hasConfirmedTrigger) return true;
  const combined = items.map((el) => el.textContent || "").join("\n");
  if (
    /重命名(?:分组|分区)|删除(?:分组|分区)|rename\s+section|delete\s+section|默认\s*harness|default\s+harness|置顶工作区|取消置顶工作区|pin\s+workspace|unpin\s+workspace|删除工作区|delete\s+workspace/iu.test(
      combined,
    )
  ) {
    return false;
  }
  const hasSessionAction =
    /归档|取消归档|置顶|标记为未读|标为未读|删除会话|分叉会话|复制会话链接|引用会话|移至分组|移出分组|移动到分区|移回无分区|archive|unarchive|pin|fork|mark as unread|copy session link|reference session|delete session|move to section|remove from section/iu.test(
      combined,
    );
  if (hasSessionAction) return true;
  return /重命名|rename/iu.test(combined);
}

export function clampPaneWidth(rawWidth, viewportWidth) {
  const numeric = Number(rawWidth);
  const preferred = Number.isFinite(numeric) ? Math.round(numeric) : DEFAULT_PANE_WIDTH;
  const vp = Number(viewportWidth);
  const maxByViewport =
    Number.isFinite(vp) && vp > 0
      ? Math.max(MIN_PANE_WIDTH, Math.floor(vp - MIN_MAIN_WIDTH))
      : MAX_PANE_WIDTH;
  const upper = Math.min(MAX_PANE_WIDTH, maxByViewport);
  return Math.max(MIN_PANE_WIDTH, Math.min(upper, preferred));
}

export function isDesktopViewport(viewportWidth) {
  const width = Number(viewportWidth);
  return Number.isFinite(width) && width >= MIN_DESKTOP_WIDTH;
}

function elementMatchesOrContains(node, selector) {
  if (!node || node.nodeType !== 1) return false;
  if (typeof node.matches === "function" && node.matches(selector)) return true;
  if (typeof node.querySelector === "function" && node.querySelector(selector) !== null) return true;
  return false;
}

export function classifyMutations(
  records,
  { isDesktop, paneOpen, hasMountedBadges, hasMountedMenus },
) {
  const checkMenus = Boolean(isDesktop || hasMountedMenus);
  const checkRows = Boolean(paneOpen || hasMountedBadges);
  if (!checkMenus && !checkRows) {
    return { rows: false, menus: false };
  }
  let rows = false;
  let menus = false;
  for (const record of records) {
    if (!record) continue;
    if (record.type === "attributes") {
      if (checkMenus && record.attributeName === "aria-expanded") menus = true;
      if (checkRows && record.attributeName === "data-row-key") rows = true;
    } else if (record.type === "childList") {
      const target = record.target;
      const targetIsElement = Boolean(target && target.nodeType === 1);
      if (checkMenus && !menus) {
        if (
          targetIsElement &&
          typeof target.closest === "function" &&
          target.closest('[role="menu"]')
        ) {
          menus = true;
        } else {
          for (const list of [record.addedNodes, record.removedNodes]) {
            if (!list) continue;
            for (const node of list) {
              if (elementMatchesOrContains(node, '[role="menu"]')) {
                menus = true;
                break;
              }
            }
            if (menus) break;
          }
        }
      }
      if (checkRows && !rows) {
        if (
          targetIsElement &&
          typeof target.closest === "function" &&
          target.closest(SESSION_ROW_SELECTOR)
        ) {
          rows = true;
        } else {
          for (const list of [record.addedNodes, record.removedNodes]) {
            if (!list) continue;
            for (const node of list) {
              if (elementMatchesOrContains(node, SESSION_ROW_SELECTOR)) {
                rows = true;
                break;
              }
            }
            if (rows) break;
          }
        }
      }
    }
    if ((!checkMenus || menus) && (!checkRows || rows)) break;
  }
  return { rows, menus };
}

export function isGuestLocation(search, hasParent) {
  if (!hasParent) return false;
  const params = new URLSearchParams(search || "");
  return params.get(SIDE_PANE_PARAM) === "1";
}

export function buildGuestUrl(baseHref, threadId) {
  const url = new URL(baseHref);
  url.searchParams.set(SIDE_PANE_PARAM, "1");
  if (threadId) {
    url.searchParams.set(SIDE_THREAD_PARAM, threadId);
  } else {
    url.searchParams.delete(SIDE_THREAD_PARAM);
  }
  url.hash = "";
  return url.toString();
}

export function createMessages(locale) {
  const zh = String(locale || "").toLowerCase().startsWith("zh");
  if (zh) {
    return {
      menuOpenSide: "在侧栏中打开",
      menuAlreadyInSide: "已在侧栏中打开",
      sideBadge: "侧栏",
      untitled: "未命名会话",
      loading: "正在加载会话…",
      swapLabel: "互换",
      swapTitle: "与主工作区互换会话位置",
      promoteTitle: "在主工作区打开并关闭侧栏",
      closeTitle: "关闭侧栏副窗",
      resizeLabel: "拖动调整侧栏宽度",
    };
  }
  return {
    menuOpenSide: "Open in Side Pane",
    menuAlreadyInSide: "Open in Side Pane (Active)",
    sideBadge: "Side",
    untitled: "Untitled Session",
    loading: "Loading session…",
    swapLabel: "Swap",
    swapTitle: "Swap with main workspace session",
    promoteTitle: "Open in main workspace and close side pane",
    closeTitle: "Close side pane",
    resizeLabel: "Drag to resize side pane",
  };
}

function getDocumentLocale(doc) {
  return doc.documentElement?.lang || navigator.language || "en";
}

function splitPaneSvg() {
  return '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="1.75" y="2.5" width="12.5" height="11" rx="2"/><line x1="9.5" y1="2.5" x2="9.5" y2="13.5"/></svg>';
}

function swapSvg() {
  return '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11.5 3.25 13.75 5.5 11.5 7.75"/><path d="M2.25 5.5h11.5"/><path d="M4.5 12.75 2.25 10.5 4.5 8.25"/><path d="M13.75 10.5H2.25"/></svg>';
}

function promoteSvg() {
  return '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6.25 9.75 12.5 3.5"/><path d="M8.5 3.5h4v4"/><path d="M12.5 9.25v2.5a1.25 1.25 0 0 1-1.25 1.25h-7a1.25 1.25 0 0 1-1.25-1.25v-7A1.25 1.25 0 0 1 4.25 3.5h2.5"/></svg>';
}

function closeSvg() {
  return '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8"/></svg>';
}

function extractRowTitle(row) {
  const titleEl = row.querySelector('[class*="title"], [data-thread-title]');
  const candidate = titleEl?.textContent?.trim();
  if (candidate) return candidate.replace(/\s+/gu, " ").slice(0, 180);
  const explicit = row.getAttribute("aria-label");
  if (explicit && explicit.trim()) return explicit.trim().slice(0, 180);
  return (row.textContent || "").replace(/\s+/gu, " ").trim().slice(0, 180);
}

function findExpandedSessionRow(doc) {
  const expandedTriggers = doc.querySelectorAll(
    `${SESSION_ROW_SELECTOR} button[aria-haspopup="menu"][aria-expanded="true"]`,
  );
  for (const trigger of expandedTriggers) {
    const row = trigger.closest(SESSION_ROW_SELECTOR);
    if (!row) continue;
    const threadId = parseSessionIdFromRowKey(row.getAttribute("data-row-key") || "");
    if (threadId) return { row, threadId };
  }
  return null;
}

function hasExpandedNonSessionRow(doc) {
  const expanded = doc.querySelectorAll(
    `${SESSION_ROW_SELECTOR} button[aria-haspopup="menu"][aria-expanded="true"]`,
  );
  for (const trigger of expanded) {
    const row = trigger.closest(SESSION_ROW_SELECTOR);
    if (!row) continue;
    if (!parseSessionIdFromRowKey(row.getAttribute("data-row-key") || "")) {
      return true;
    }
  }
  return false;
}

function sleep(ms, signal) {
  return new Promise((resolve) => {
    if (signal?.aborted) {
      resolve();
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      resolve();
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

async function activateGuestMode(api) {
  const doc = document;
  const win = window;
  const origin = win.location.origin;

  doc.documentElement.setAttribute(GUEST_ATTR, "1");
  api.dom.mark(doc.documentElement, "guest");

  let requestSeq = 0;
  let lastRequestedId = new URLSearchParams(win.location.search).get(SIDE_THREAD_PARAM) || null;

  function postToParent(payload) {
    if (api.signal.aborted) return;
    try {
      win.parent.postMessage({ channel: CHANNEL, ...payload }, origin);
    } catch {
      // Parent may be navigating or unloading.
    }
  }

  function postCurrentState(fallbackId) {
    const active = api.session.getActive();
    postToParent({
      type: "state",
      threadId: active?.id ?? fallbackId ?? lastRequestedId ?? null,
      title: active?.title ?? "",
      running: Boolean(active?.running),
    });
  }

  async function openThreadReliably(threadId) {
    if (!threadId || api.signal.aborted) return;
    const seq = ++requestSeq;
    lastRequestedId = threadId;

    const retryDelays = [0, 180, 320, 500, 800, 1200];
    for (const delay of retryDelays) {
      if (api.signal.aborted || seq !== requestSeq) return;
      if (delay > 0) await sleep(delay, api.signal);
      if (api.signal.aborted || seq !== requestSeq) return;

      const activeBefore = api.session.getActive();
      if (activeBefore?.id === threadId) {
        postCurrentState(threadId);
        return;
      }

      try {
        await api.navigate.openThread(threadId);
      } catch {
        // Retry while the embedded Web UI finishes booting.
      }

      if (api.signal.aborted || seq !== requestSeq) return;
      const activeAfter = api.session.getActive();
      if (activeAfter?.id === threadId) {
        postCurrentState(threadId);
        return;
      }
    }

    if (!api.signal.aborted && seq === requestSeq) {
      postCurrentState(threadId);
    }
  }

  const onMessage = (event) => {
    if (api.signal.aborted) return;
    if (event.origin !== origin || event.source !== win.parent) return;
    const data = event.data;
    if (!data || typeof data !== "object" || data.channel !== CHANNEL) return;

    if (data.type === "open" && typeof data.threadId === "string" && data.threadId.trim()) {
      void openThreadReliably(data.threadId.trim());
    } else if (data.type === "ping") {
      const active = api.session.getActive();
      postToParent({
        type: "ready",
        threadId: active?.id ?? lastRequestedId,
        title: active?.title ?? "",
        running: Boolean(active?.running),
      });
    }
  };

  win.addEventListener("message", onMessage, { signal: api.signal });

  const stopSession = api.session.onChange((session) => {
    if (api.signal.aborted) return;
    postToParent({
      type: "state",
      threadId: session?.id ?? lastRequestedId,
      title: session?.title ?? "",
      running: Boolean(session?.running),
    });
  });

  postToParent({
    type: "ready",
    threadId: lastRequestedId,
    title: api.session.getActive()?.title ?? "",
    running: Boolean(api.session.getActive()?.running),
  });

  if (lastRequestedId) {
    void openThreadReliably(lastRequestedId);
  }

  return () => {
    stopSession();
    doc.documentElement.removeAttribute(GUEST_ATTR);
    try {
      api.dom.unmark(doc.documentElement, "guest");
    } catch {
      // Ignore during teardown.
    }
  };
}

async function activateHostMode(api) {
  const doc = document;
  const win = window;
  const origin = win.location.origin;

  let storedWidth = DEFAULT_PANE_WIDTH;
  try {
    const saved = await api.storage.get();
    if (saved && typeof saved.paneWidth === "number") {
      storedWidth = saved.paneWidth;
    }
  } catch {
    // Fallback to default width.
  }
  if (api.signal.aborted) return;

  let paneOpen = false;
  let sideThreadId = null;
  let sideTitle = "";
  let sideRunning = false;
  let iframeReady = false;
  let pendingThreadId = null;
  let lastTrigger = { threadId: null, title: "", at: 0 };

  let paneMount = null;
  let paneEl = null;
  let iframeEl = null;
  let loadingEl = null;
  let titleEl = null;
  let dotEl = null;
  let swapBtn = null;
  let promoteBtn = null;
  let closeBtn = null;
  let resizerEl = null;
  let flashTimer = null;

  const mountedMenuItems = new Set();
  const mountedRowBadges = new Map();
  // Cache viewport width and refresh only on resize / explicit user actions so
  // MutationObserver callbacks never read window.innerWidth during style-dirty frames.
  let viewportWidth = win.innerWidth;

  function effectiveWidth() {
    return clampPaneWidth(storedWidth, viewportWidth);
  }

  function applyLayoutState() {
    const active = paneOpen && isDesktopViewport(viewportWidth);
    if (active) {
      const width = effectiveWidth();
      doc.documentElement.style.setProperty(PANE_WIDTH_VAR, `${width}px`);
      doc.documentElement.setAttribute(HOST_OPEN_ATTR, "1");
      api.dom.mark(doc.documentElement, "open");
      if (paneEl) {
        paneEl.hidden = false;
        paneEl.style.width = `${width}px`;
      }
    } else {
      doc.documentElement.removeAttribute(HOST_OPEN_ATTR);
      doc.documentElement.style.removeProperty(PANE_WIDTH_VAR);
      try {
        api.dom.unmark(doc.documentElement, "open");
      } catch {
        // Ignore during teardown.
      }
      if (paneEl) {
        paneEl.hidden = true;
      }
    }
  }

  function updatePaneHeader() {
    const msg = createMessages(getDocumentLocale(doc));
    const displayTitle = sideTitle || msg.untitled;
    if (titleEl) {
      titleEl.textContent = displayTitle;
      titleEl.title = displayTitle;
    }
    if (dotEl) {
      dotEl.classList.toggle("is-running", Boolean(sideRunning));
    }
    if (swapBtn) {
      swapBtn.title = msg.swapTitle;
      swapBtn.setAttribute("aria-label", msg.swapTitle);
      const label = swapBtn.querySelector(".cx-ds-btn-text");
      if (label) label.textContent = msg.swapLabel;
    }
    if (promoteBtn) {
      promoteBtn.title = msg.promoteTitle;
      promoteBtn.setAttribute("aria-label", msg.promoteTitle);
    }
    if (closeBtn) {
      closeBtn.title = msg.closeTitle;
      closeBtn.setAttribute("aria-label", msg.closeTitle);
    }
    if (resizerEl) {
      resizerEl.setAttribute("aria-label", msg.resizeLabel);
    }
    if (loadingEl) {
      const loadingText = loadingEl.querySelector(".cx-ds-loading-text");
      if (loadingText) loadingText.textContent = msg.loading;
    }
  }

  function flashPaneHeader() {
    if (!paneEl) return;
    if (flashTimer !== null) {
      clearTimeout(flashTimer);
      flashTimer = null;
    }
    paneEl.classList.remove("is-flash");
    void paneEl.offsetWidth;
    paneEl.classList.add("is-flash");
    flashTimer = setTimeout(() => {
      flashTimer = null;
      paneEl?.classList.remove("is-flash");
    }, 450);
  }

  function postToGuest(payload) {
    const targetWindow = iframeEl?.contentWindow;
    if (!targetWindow) return false;
    try {
      targetWindow.postMessage({ channel: CHANNEL, ...payload }, origin);
      return true;
    } catch {
      return false;
    }
  }

  function removeBadgeForRow(row) {
    const record = mountedRowBadges.get(row);
    if (record) {
      record.dispose();
      mountedRowBadges.delete(row);
    }
    try {
      api.dom.unmark(row, "in-side");
    } catch {
      // Ignore during teardown.
    }
  }

  function syncSideRowMarkers() {
    if (api.signal.aborted) return;
    const activeSideId = paneOpen && isDesktopViewport(viewportWidth) ? sideThreadId : null;
    if (!activeSideId && mountedRowBadges.size === 0) return;
    const msg = createMessages(getDocumentLocale(doc));
    const rows = doc.querySelectorAll(SESSION_ROW_SELECTOR);
    const seen = new Set();

    for (const row of rows) {
      const rowThreadId = parseSessionIdFromRowKey(row.getAttribute("data-row-key") || "");
      if (!rowThreadId) continue;
      seen.add(row);
      if (activeSideId && rowThreadId === activeSideId) {
        api.dom.mark(row, "in-side");
        const existing = mountedRowBadges.get(row);
        if (!existing || !existing.container.isConnected) {
          existing?.dispose();
          const hostTarget = row.querySelector('[class*="sessionMain"]') ?? row;
          const mounted = api.dom.mount(hostTarget, "append");
          if (mounted) {
            mounted.container.className = "cx-ds-row-badge-wrap";
            mounted.container.setAttribute(ROW_BADGE_ATTR, rowThreadId);
            const pill = doc.createElement("span");
            pill.className = "cx-ds-row-badge";
            pill.textContent = msg.sideBadge;
            mounted.container.append(pill);
            mountedRowBadges.set(row, mounted);
          }
        }
      } else if (mountedRowBadges.has(row)) {
        removeBadgeForRow(row);
      }
    }

    for (const [row] of [...mountedRowBadges]) {
      if (!seen.has(row) || !row.isConnected) {
        removeBadgeForRow(row);
      }
    }
  }

  function ensurePaneDom(initialThreadId) {
    if (paneMount && paneEl && paneEl.isConnected) return;

    paneMount?.dispose();
    paneMount = api.dom.mount(doc.body, "append") ?? null;
    if (!paneMount) return;

    const container = paneMount.container;
    container.className = "cx-ds-host-root";

    const aside = doc.createElement("aside");
    aside.className = "cx-ds-pane";
    aside.setAttribute("data-cx-ds-pane", "1");

    const resizer = doc.createElement("div");
    resizer.className = "cx-ds-resizer";
    resizer.setAttribute("role", "separator");
    resizer.setAttribute("aria-orientation", "vertical");

    const header = doc.createElement("header");
    header.className = "cx-ds-header";

    const titleGroup = doc.createElement("div");
    titleGroup.className = "cx-ds-title-group";

    const iconWrap = doc.createElement("span");
    iconWrap.className = "cx-ds-header-icon";
    iconWrap.innerHTML = splitPaneSvg();

    const dot = doc.createElement("span");
    dot.className = "cx-ds-dot";
    dot.setAttribute("aria-hidden", "true");

    const titleSpan = doc.createElement("span");
    titleSpan.className = "cx-ds-title";

    titleGroup.append(iconWrap, dot, titleSpan);

    const actions = doc.createElement("div");
    actions.className = "cx-ds-actions";

    const swap = doc.createElement("button");
    swap.type = "button";
    swap.className = "cx-ds-btn cx-ds-btn-swap";
    swap.setAttribute("data-cx-ds-action", "swap");
    swap.innerHTML = `${swapSvg()}<span class="cx-ds-btn-text"></span>`;
    swap.addEventListener("click", () => {
      void swapWithMain();
    });

    const promote = doc.createElement("button");
    promote.type = "button";
    promote.className = "cx-ds-btn cx-ds-btn-icon";
    promote.setAttribute("data-cx-ds-action", "promote");
    promote.innerHTML = promoteSvg();
    promote.addEventListener("click", () => {
      void promoteToMain();
    });

    const close = doc.createElement("button");
    close.type = "button";
    close.className = "cx-ds-btn cx-ds-btn-icon cx-ds-btn-close";
    close.setAttribute("data-cx-ds-action", "close");
    close.innerHTML = closeSvg();
    close.addEventListener("click", () => {
      closeSidePane();
    });

    actions.append(close, swap, promote);
    header.append(actions, titleGroup);

    const body = doc.createElement("div");
    body.className = "cx-ds-body";

    const loading = doc.createElement("div");
    loading.className = "cx-ds-loading";
    loading.innerHTML = '<span class="cx-ds-spinner"></span><span class="cx-ds-loading-text"></span>';

    const iframe = doc.createElement("iframe");
    iframe.className = "cx-ds-iframe";
    iframe.setAttribute("data-cx-ds-iframe", "1");
    iframe.setAttribute("title", "Dual Session Side Pane");
    iframe.src = buildGuestUrl(win.location.href, initialThreadId);
    iframe.addEventListener("load", () => {
      if (api.signal.aborted) return;
      postToGuest({ type: "ping" });
    });

    body.append(iframe, loading);
    aside.append(resizer, header, body);
    container.append(aside);

    paneEl = aside;
    iframeEl = iframe;
    loadingEl = loading;
    titleEl = titleSpan;
    dotEl = dot;
    swapBtn = swap;
    promoteBtn = promote;
    closeBtn = close;
    resizerEl = resizer;
    iframeReady = false;

    let dragging = false;
    let startX = 0;
    let startWidth = effectiveWidth();

    resizer.addEventListener("pointerdown", (event) => {
      if (event.button !== 0) return;
      event.preventDefault();
      dragging = true;
      startX = event.clientX;
      startWidth = effectiveWidth();
      aside.classList.add("is-resizing");
      try {
        resizer.setPointerCapture(event.pointerId);
      } catch {
        // Ignore in synthetic environments.
      }
    });

    resizer.addEventListener("pointermove", (event) => {
      if (!dragging) return;
      viewportWidth = win.innerWidth;
      const dx = startX - event.clientX;
      storedWidth = clampPaneWidth(startWidth + dx, viewportWidth);
      applyLayoutState();
    });

    const finishDrag = (event) => {
      if (!dragging) return;
      dragging = false;
      aside.classList.remove("is-resizing");
      try {
        resizer.releasePointerCapture(event.pointerId);
      } catch {
        // Ignore.
      }
      void api.storage.set({ paneWidth: storedWidth }).catch(() => undefined);
    };

    resizer.addEventListener("pointerup", finishDrag);
    resizer.addEventListener("pointercancel", finishDrag);

    updatePaneHeader();
  }

  function openInSidePane(threadId, titleHint) {
    if (!threadId || api.signal.aborted) return;
    viewportWidth = win.innerWidth;
    if (!isDesktopViewport(viewportWidth)) return;

    if (paneOpen && sideThreadId === threadId) {
      applyLayoutState();
      flashPaneHeader();
      return;
    }

    const wasMounted = Boolean(paneEl && paneEl.isConnected && iframeEl);
    paneOpen = true;
    sideThreadId = threadId;
    sideTitle = titleHint || "";
    sideRunning = false;

    if (!wasMounted) {
      pendingThreadId = threadId;
      ensurePaneDom(threadId);
    } else {
      updatePaneHeader();
      if (iframeReady) {
        pendingThreadId = null;
        postToGuest({ type: "open", threadId });
      } else {
        pendingThreadId = threadId;
      }
      flashPaneHeader();
    }

    applyLayoutState();
    updatePaneHeader();
    syncSideRowMarkers();
    syncOpenMenus();
  }

  function closeSidePane() {
    paneOpen = false;
    sideThreadId = null;
    sideTitle = "";
    sideRunning = false;
    iframeReady = false;
    pendingThreadId = null;

    if (flashTimer !== null) {
      clearTimeout(flashTimer);
      flashTimer = null;
    }

    paneMount?.dispose();
    paneMount = null;
    paneEl = null;
    iframeEl = null;
    loadingEl = null;
    titleEl = null;
    dotEl = null;
    swapBtn = null;
    promoteBtn = null;
    closeBtn = null;
    resizerEl = null;

    applyLayoutState();
    syncSideRowMarkers();
    syncOpenMenus();
  }

  async function swapWithMain() {
    if (!paneOpen || !sideThreadId || api.signal.aborted) return;
    const currentSideId = sideThreadId;
    const mainSession = api.session.getActive();

    if (!mainSession || !mainSession.id || mainSession.isBlank) {
      await promoteToMain();
      return;
    }

    if (mainSession.id === currentSideId) {
      flashPaneHeader();
      return;
    }

    const nextSideId = mainSession.id;
    const nextSideTitle = mainSession.title || "";
    const nextSideRunning = Boolean(mainSession.running);

    sideThreadId = nextSideId;
    sideTitle = nextSideTitle;
    sideRunning = nextSideRunning;
    updatePaneHeader();
    flashPaneHeader();

    if (iframeReady) {
      pendingThreadId = null;
      postToGuest({ type: "open", threadId: nextSideId });
    } else {
      pendingThreadId = nextSideId;
    }

    syncSideRowMarkers();
    syncOpenMenus();

    try {
      await api.navigate.openThread(currentSideId);
    } catch {
      // Keep side pane switched even if main navigation reports an interruption.
    }
  }

  async function promoteToMain() {
    if (!sideThreadId || api.signal.aborted) return;
    const targetId = sideThreadId;
    closeSidePane();
    try {
      await api.navigate.openThread(targetId);
    } catch {
      // Ignore navigation cancellation.
    }
  }

  const onMessage = (event) => {
    if (api.signal.aborted) return;
    if (event.origin !== origin) return;
    if (!iframeEl || event.source !== iframeEl.contentWindow) return;
    const data = event.data;
    if (!data || typeof data !== "object" || data.channel !== CHANNEL) return;

    if (data.type === "ready") {
      iframeReady = true;
      if (loadingEl) loadingEl.classList.add("is-hidden");
      const targetId = pendingThreadId || sideThreadId;
      pendingThreadId = null;
      if (targetId && data.threadId !== targetId) {
        postToGuest({ type: "open", threadId: targetId });
      }
      if (typeof data.title === "string" && data.title && (!targetId || data.threadId === targetId)) {
        sideTitle = data.title;
        sideRunning = Boolean(data.running);
        updatePaneHeader();
      }
    } else if (data.type === "state") {
      iframeReady = true;
      if (loadingEl) loadingEl.classList.add("is-hidden");
      if (typeof data.threadId === "string" && data.threadId) {
        if (!pendingThreadId || data.threadId === pendingThreadId) {
          pendingThreadId = null;
          sideThreadId = data.threadId;
          if (typeof data.title === "string" && data.title) {
            sideTitle = data.title;
          }
          sideRunning = Boolean(data.running);
          updatePaneHeader();
          syncSideRowMarkers();
          syncOpenMenus();
        }
      }
    }
  };

  win.addEventListener("message", onMessage, { signal: api.signal });

  function buildMenuItemElement(menu, threadId, title) {
    const msg = createMessages(getDocumentLocale(doc));
    const isAlreadyInSide = paneOpen && sideThreadId === threadId;

    const nativeItem = menu.querySelector(`button[role="menuitem"]:not([${MENU_ITEM_ATTR}])`);
    const nativeWrap = nativeItem?.parentElement;
    const nativeIcon = nativeItem?.querySelector("span");
    const nativeLabel = nativeItem?.querySelectorAll("span")?.[1];

    const wrap = doc.createElement("div");
    wrap.setAttribute(MENU_ITEM_ATTR, threadId);
    wrap.className = [nativeWrap?.className || "", "cx-ds-menu-wrap"].filter(Boolean).join(" ");

    const button = doc.createElement("button");
    button.type = "button";
    button.setAttribute("role", "menuitem");
    button.setAttribute(MENU_ITEM_ATTR, threadId);
    button.setAttribute("data-cx-ds-active", String(isAlreadyInSide));
    button.className = [
      nativeItem?.className || "",
      "cx-ds-menuitem",
      isAlreadyInSide ? "is-active" : "",
    ]
      .filter(Boolean)
      .join(" ");

    const iconSpan = doc.createElement("span");
    iconSpan.className = [nativeIcon?.className || "", "cx-ds-menu-icon"].filter(Boolean).join(" ");
    iconSpan.innerHTML = splitPaneSvg();

    const labelSpan = doc.createElement("span");
    labelSpan.className = [nativeLabel?.className || "", "cx-ds-menu-label"]
      .filter(Boolean)
      .join(" ");
    labelSpan.textContent = isAlreadyInSide ? msg.menuAlreadyInSide : msg.menuOpenSide;

    button.append(iconSpan, labelSpan);
    if (isAlreadyInSide) {
      const badge = doc.createElement("span");
      badge.className = "cx-ds-menu-pill";
      badge.textContent = msg.sideBadge;
      button.append(badge);
    }

    button.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      openInSidePane(threadId, title);
      doc.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });

    wrap.append(button);
    return wrap;
  }

  function clearInjectedMenus() {
    for (const item of mountedMenuItems) item.remove();
    mountedMenuItems.clear();
  }

  function injectIntoMenu(menu) {
    if (api.signal.aborted) return;
    if (!isDesktopViewport(viewportWidth)) return;
    if (menu.closest('[role="menu"]') !== menu) return;
    if (menu.hasAttribute("data-dockkit-tab-menu")) return;
    if (hasExpandedNonSessionRow(doc)) return;

    const expanded = findExpandedSessionRow(doc);
    let threadId = expanded?.threadId ?? null;
    let title = expanded ? extractRowTitle(expanded.row) : "";
    let confirmedTrigger = Boolean(expanded);

    if (!threadId && Date.now() - lastTrigger.at <= 2500 && lastTrigger.threadId) {
      threadId = lastTrigger.threadId;
      title = lastTrigger.title;
      confirmedTrigger = false;
    }

    if (!threadId) return;
    if (!isLikelySessionMenu(menu, confirmedTrigger)) return;

    const container = menu.querySelector(':scope > [role="presentation"]') ?? menu;
    const existing = container.querySelector(`[${MENU_ITEM_ATTR}]`);
    const isAlreadyInSide = paneOpen && sideThreadId === threadId;
    if (existing) {
      if (
        existing.getAttribute(MENU_ITEM_ATTR) === threadId &&
        existing.querySelector("button")?.getAttribute("data-cx-ds-active") ===
          String(isAlreadyInSide)
      ) {
        return;
      }
      existing.remove();
      mountedMenuItems.delete(existing);
    }

    const itemEl = buildMenuItemElement(menu, threadId, title);
    const nativeItems = [...container.querySelectorAll('button[role="menuitem"]')];
    const firstItem = nativeItems[0];
    const firstWrap = firstItem?.closest("div");
    if (firstWrap && firstWrap.parentElement === container) {
      container.insertBefore(itemEl, firstWrap);
    } else {
      container.prepend(itemEl);
    }
    mountedMenuItems.add(itemEl);
  }

  function syncOpenMenus() {
    if (api.signal.aborted) return;
    if (!isDesktopViewport(viewportWidth)) {
      if (mountedMenuItems.size > 0) clearInjectedMenus();
      return;
    }
    for (const menu of doc.querySelectorAll('[role="menu"]')) {
      injectIntoMenu(menu);
    }
    for (const node of [...mountedMenuItems]) {
      if (!node.isConnected) mountedMenuItems.delete(node);
    }
  }

  function recordInteraction(event) {
    const target = event.target instanceof Element ? event.target : null;
    if (!target) return;
    const row = target.closest(SESSION_ROW_SELECTOR);
    if (!row) {
      if (target.closest('button[aria-haspopup="menu"]')) {
        lastTrigger = { threadId: null, title: "", at: 0 };
      }
      return;
    }
    const threadId = parseSessionIdFromRowKey(row.getAttribute("data-row-key") || "");
    if (!threadId) {
      lastTrigger = { threadId: null, title: "", at: 0 };
      return;
    }
    lastTrigger = {
      threadId,
      title: extractRowTitle(row),
      at: Date.now(),
    };
  }

  let scheduled = false;
  let pendingRowSync = false;
  let pendingMenuSync = false;
  function scheduleSync({ rows = false, menus = false } = {}) {
    if (api.signal.aborted || (!rows && !menus)) return;
    pendingRowSync ||= rows;
    pendingMenuSync ||= menus;
    if (scheduled) return;
    scheduled = true;
    queueMicrotask(() => {
      scheduled = false;
      const runRows = pendingRowSync;
      const runMenus = pendingMenuSync;
      pendingRowSync = false;
      pendingMenuSync = false;
      if (runRows) syncSideRowMarkers();
      if (runMenus) syncOpenMenus();
    });
  }

  doc.addEventListener("pointerdown", recordInteraction, { capture: true, signal: api.signal });
  doc.addEventListener("contextmenu", recordInteraction, { capture: true, signal: api.signal });
  doc.addEventListener("keydown", recordInteraction, { capture: true, signal: api.signal });

  const onResize = () => {
    if (api.signal.aborted) return;
    viewportWidth = win.innerWidth;
    applyLayoutState();
    syncSideRowMarkers();
    syncOpenMenus();
  };
  win.addEventListener("resize", onResize, { signal: api.signal });

  const stopStorage = api.storage.onChange((values) => {
    if (api.signal.aborted) return;
    if (values && typeof values.paneWidth === "number") {
      storedWidth = values.paneWidth;
      applyLayoutState();
    }
  });

  const observer = new MutationObserver((records) => {
    const needed = classifyMutations(records, {
      isDesktop: isDesktopViewport(viewportWidth),
      paneOpen,
      hasMountedBadges: mountedRowBadges.size > 0,
      hasMountedMenus: mountedMenuItems.size > 0,
    });
    if (needed.rows || needed.menus) {
      scheduleSync(needed);
    }
  });
  observer.observe(doc.body ?? doc.documentElement, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["aria-expanded", "data-row-key"],
  });

  syncOpenMenus();

  return () => {
    observer.disconnect();
    stopStorage();
    clearInjectedMenus();
    for (const [row] of [...mountedRowBadges]) removeBadgeForRow(row);
    closeSidePane();
  };
}

export async function activate(api) {
  if (isGuestLocation(window.location.search, window.parent !== window)) {
    return activateGuestMode(api);
  }
  return activateHostMode(api);
}

export const PLUGIN_ID = EXTENSION_ID;
