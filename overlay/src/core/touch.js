(() => {
  let touchSession = null;
  let lastTap = { time: 0, x: 0, y: 0 };

  function emitMouse(target, type, clientX, clientY) {
    const evt = new MouseEvent(type, {
      bubbles: true,
      cancelable: true,
      clientX,
      clientY,
      button: 0,
      buttons: type === "mouseup" ? 0 : 1,
    });
    target.dispatchEvent(evt);
  }

  function hasInteractiveShapeAt(clientX, clientY) {
    const rect = overlay.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    const shapes = getShapes();
    const curRes = getCurrentResolution();
    const sel = getSelectedShape();
    if (sel && isShapeVisible(sel, curRes) && !sel.locked && !state.config.lockAll) {
      if (hitTestBoxHandle(sel, sx, sy) || hitTestPoint(sel, sx, sy) !== -1) return sel;
    }
    for (let i = shapes.length - 1; i >= 0; i--) {
      const sh = shapes[i];
      if (!isShapeVisible(sh, curRes)) continue;
      if (!sh.locked && !state.config.lockAll) {
        if (hitTestBoxHandle(sh, sx, sy) || hitTestPoint(sh, sx, sy) !== -1) return sh;
      }
      if (hitTest(sh, sx, sy)) return sh;
    }
    return null;
  }

  function clearTouchTimers() {
    if (touchSession && touchSession.longPressTimer) {
      clearTimeout(touchSession.longPressTimer);
      touchSession.longPressTimer = null;
    }
  }

  let savedTouchCss = null;

  function lockTouchScroll() {
    if (savedTouchCss) return;
    const docEl = document.documentElement;
    savedTouchCss = {
      touchAction: docEl.style.touchAction,
      overscrollBehavior: docEl.style.overscrollBehavior,
    };
    docEl.style.touchAction = "none";
    docEl.style.overscrollBehavior = "none";
  }

  function unlockTouchScroll() {
    if (!savedTouchCss) return;
    const docEl = document.documentElement;
    docEl.style.touchAction = savedTouchCss.touchAction;
    docEl.style.overscrollBehavior = savedTouchCss.overscrollBehavior;
    savedTouchCss = null;
  }

  function cancelTouchSession() {
    if (!touchSession) return;
    clearTouchTimers();
    unlockTouchScroll();
    if (touchSession.captured && !(touchSession.isDrawMode && state.draft)) {
      emitMouse(window, "mouseup", touchSession.lastX, touchSession.lastY);
    }
    touchSession = null;
  }

  window.addEventListener(
    "touchstart",
    (e) => {
      if (state.nativeTvMode || !state.visible || state.drawingsHidden) return;
      const tgt = /** @type {Node | null} */ (e.target);
      if (modalCtx || popover.contains(tgt) || isUiTarget(tgt)) return;
      if (e.touches.length > 1) {
        cancelTouchSession();
        return;
      }
      const t = e.touches[0];
      if (!t || !isChartAreaTarget(e.target) || !isInsideChart(t.clientX, t.clientY)) return;

      const isDrawMode = state.tool !== "cursor";
      const hitShape = isDrawMode ? null : hasInteractiveShapeAt(t.clientX, t.clientY);
      const shouldCapture = isDrawMode || Boolean(hitShape);

      touchSession = {
        id: t.identifier,
        startX: t.clientX,
        startY: t.clientY,
        lastX: t.clientX,
        lastY: t.clientY,
        startTime: Date.now(),
        moved: false,
        captured: shouldCapture,
        isDrawMode,
        hitShape,
        longPressed: false,
        longPressTimer: null,
      };

      if (shouldCapture) {
        lockTouchScroll();
        e.preventDefault();
        e.stopPropagation();
        emitMouse(isDrawMode ? overlay : window, "mousedown", t.clientX, t.clientY);
        if (state.pathDraft || hitShape) {
          touchSession.longPressTimer = setTimeout(() => {
            if (!touchSession || touchSession.moved) return;
            touchSession.longPressed = true;
            if (state.pathDraft) {
              emitMouse(overlay, "dblclick", touchSession.lastX, touchSession.lastY);
            } else if (touchSession.hitShape) {
              setSingleSelection(touchSession.hitShape.id);
              refreshPropBar();
              openSettingsModal(touchSession.hitShape);
            }
          }, 480);
        }
      }
    },
    { passive: false, capture: true }
  );

  window.addEventListener(
    "touchmove",
    (e) => {
      if (!touchSession) return;
      if (e.touches.length > 1) {
        cancelTouchSession();
        return;
      }
      const t = Array.from(e.touches).find((item) => item.identifier === touchSession.id) || e.touches[0];
      if (!t) return;
      touchSession.lastX = t.clientX;
      touchSession.lastY = t.clientY;
      if (Math.hypot(t.clientX - touchSession.startX, t.clientY - touchSession.startY) > 8) {
        touchSession.moved = true;
        clearTouchTimers();
      }
      if (touchSession.captured) {
        e.preventDefault();
        e.stopPropagation();
        emitMouse(window, "mousemove", t.clientX, t.clientY);
      }
    },
    { passive: false, capture: true }
  );

  window.addEventListener(
    "touchend",
    (e) => {
      if (!touchSession) return;
      const session = touchSession;
      clearTouchTimers();
      unlockTouchScroll();
      touchSession = null;

      if (session.captured) {
        e.preventDefault();
        e.stopPropagation();
        if (!session.longPressed) {
          emitMouse(window, "mouseup", session.lastX, session.lastY);
          if (!session.isDrawMode && !session.moved) {
            const now = Date.now();
            if (now - lastTap.time < 320 && Math.hypot(session.lastX - lastTap.x, session.lastY - lastTap.y) < 24) {
              emitMouse(window, "dblclick", session.lastX, session.lastY);
              lastTap.time = 0;
            } else {
              lastTap = { time: now, x: session.lastX, y: session.lastY };
            }
          }
        }
      } else if (!session.moved && Date.now() - session.startTime < 260) {
        if (state.selectedId || state.selectedIds.size) {
          clearSelection();
          refreshPropBar();
        }
      }
    },
    { passive: false, capture: true }
  );

  window.addEventListener("touchcancel", cancelTouchSession, { capture: true });
})();

