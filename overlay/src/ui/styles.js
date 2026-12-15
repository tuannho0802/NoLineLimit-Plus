  const styleEl = document.createElement("style");
  styleEl.id = "tv-draw-styles";
  styleEl.textContent = window.__TV_DRAW_CSS__ || "";
  document.head.appendChild(styleEl);

  function tvIcon(selectors, fallbackPaths, size = 18) {
    for (const sel of selectors) {
      const el = document.querySelector(sel);
      const svg = el ? (el.tagName === "svg" ? el : el.querySelector("svg")) : null;
      if (svg) {
        const clone = svg.cloneNode(true);
        clone.setAttribute("width", String(size));
        clone.setAttribute("height", String(size));
        clone.style.display = "block";
        return clone.outerHTML;
      }
    }
    return `<svg width="${size}" height="${size}" viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round">${fallbackPaths}</svg>`;
  }

  const ICONS = {
    logo: `<svg width="22" height="22" viewBox="0 0 28 28" fill="none"><defs><linearGradient id="nllg" x1="0" y1="0" x2="28" y2="28" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#3b82f6"/><stop offset="100%" stop-color="#1d4ed8"/></linearGradient></defs><rect x="2" y="2" width="24" height="24" rx="7" fill="url(#nllg)"/><path d="M7.5 19.5L11.5 11.5L16 16.5L20.5 8.5" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="7.5" cy="19.5" r="2.1" fill="#1d4ed8" stroke="#ffffff" stroke-width="1.3"/><circle cx="11.5" cy="11.5" r="2" fill="#1d4ed8" stroke="#ffffff" stroke-width="1.3"/><circle cx="16" cy="16.5" r="2" fill="#1d4ed8" stroke="#ffffff" stroke-width="1.3"/><circle cx="20.5" cy="8.5" r="2.1" fill="#1d4ed8" stroke="#ffffff" stroke-width="1.3"/></svg>`,
    drag: `<svg width="13" height="13" viewBox="0 0 28 28" fill="currentColor"><circle cx="11" cy="8" r="1.4"/><circle cx="17" cy="8" r="1.4"/><circle cx="11" cy="14" r="1.4"/><circle cx="17" cy="14" r="1.4"/><circle cx="11" cy="20" r="1.4"/><circle cx="17" cy="20" r="1.4"/></svg>`,
    template: `<svg width="18" height="18" viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="1.4"><rect x="5" y="5" width="7" height="7" rx="1"/><rect x="16" y="5" width="7" height="7" rx="1"/><rect x="5" y="16" width="7" height="7" rx="1"/><path d="M19.5 16v7M16 19.5h7"/></svg>`,
    pencil: `<svg width="17" height="17" viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M17.5 6.5l4 4-11 11H6.5v-4l11-11z"/></svg>`,
    bucket: `<svg width="17" height="17" viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M12 5l9 9-7 7-9-9 7-7z"/><path d="M22 18c0 2-1.5 3.5-1.5 3.5S19 20 19 18a1.5 1.5 0 013 0z"/></svg>`,
    textBtn: `<svg width="17" height="17" viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M7 7h14M14 7v13M10 20h8"/></svg>`,
    lock: tvIcon(['[data-name="lock-all-drawings"] svg', '[aria-label*="Lock"] svg'], `<rect x="7" y="13" width="14" height="9" rx="1.5"/><path d="M10 13V9a4 4 0 018 0v4"/>`),
    undo: tvIcon(['[data-name="undo"] svg', '[aria-label*="Undo"] svg'], `<path d="M9 11H5V7"/><path d="M5 11a9 9 0 111.5 9.5"/>`),
    trash: tvIcon(['[data-name="remove-all-drawings"] svg', '[aria-label*="Remove"] svg'], `<polyline points="6 8 22 8"/><path d="M10 8V5h8v3"/><path d="M8 8l1 14h10l1-14"/>`),
    star: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><polygon points="12 2.5 14.9 8.6 21.5 9.5 16.7 14.1 17.9 20.7 12 17.5 6.1 20.7 7.3 14.1 2.5 9.5 9.1 8.6"/></svg>`,
    camera: `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M8.5 6L10 4h4l1.5 2H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V8a2 2 0 012-2h3.5z"/><circle cx="12" cy="12.5" r="3.2"/></svg>`,
    settings: `<svg width="18" height="18" viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="1.4"><polygon points="14,4 22.5,9 22.5,19 14,24 5.5,19 5.5,9"/><circle cx="14" cy="14" r="3.2"/></svg>`,
    clone: `<svg width="16" height="16" viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="1.4"><rect x="9" y="9" width="12" height="12" rx="1.5"/><path d="M7 19H6a1.5 1.5 0 01-1.5-1.5V6A1.5 1.5 0 016 4.5h11.5A1.5 1.5 0 0119 6v1"/></svg>`,
    more: `<svg width="17" height="17" viewBox="0 0 28 28" fill="currentColor"><circle cx="8" cy="14" r="1.4"/><circle cx="14" cy="14" r="1.4"/><circle cx="20" cy="14" r="1.4"/></svg>`,
    close: `<svg width="15" height="15" viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><line x1="7" y1="7" x2="21" y2="21"/><line x1="21" y1="7" x2="7" y2="21"/></svg>`,
    layers: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 12 12 17 22 12"/><polyline points="2 17 12 22 22 17"/></svg>`,
    copy: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>`,
    eyeOpen: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7-11-7-11-7z"/><circle cx="12" cy="12" r="3"/></svg>`,
    eyeOff: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><line x1="1" y1="1" x2="23" y2="23"/></svg>`,
    unlock: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 7.87-1"/></svg>`,
    tree: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><circle cx="4" cy="6" r="1"/><circle cx="4" cy="12" r="1"/><circle cx="4" cy="18" r="1"/></svg>`,
    clock: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15 14"/></svg>`,
    arrowUp: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="18 15 12 9 6 15"/></svg>`,
    arrowDown: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>`,
    alert: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 1.5"/><path d="M5 3L2 6"/><path d="M22 6l-3-3"/></svg>`,
  };

  function getToolIconSvg(toolId) {
    const map = {
      trend: [['[data-name*="TrendLine" i] svg', '[aria-label*="Trend line" i] svg', '[aria-label*="Trendline" i] svg'], `<line x1="8.4" y1="19.6" x2="19.6" y2="8.4"/><circle cx="7" cy="21" r="2"/><circle cx="21" cy="7" r="2"/>`],
      ray: [['[data-name*="LineToolRay" i] svg', '[aria-label="Ray" i] svg'], `<circle cx="7" cy="21" r="2"/><line x1="8.5" y1="19.5" x2="22" y2="6"/><circle cx="14.5" cy="13.5" r="2"/>`],
      infoline: [['[data-name*="InfoLine" i] svg', '[aria-label*="Info line" i] svg'], `<line x1="6.5" y1="19.5" x2="21.5" y2="8.5"/><circle cx="6.5" cy="19.5" r="1.8"/><circle cx="21.5" cy="8.5" r="1.8"/><rect x="11" y="6" width="6" height="4" rx="1"/>`],
      ext: [['[data-name*="Extended" i] svg', '[aria-label*="Extended line" i] svg'], `<line x1="4.5" y1="22.5" x2="23.5" y2="5.5"/><circle cx="10" cy="17.5" r="2"/><circle cx="18" cy="10.5" r="2"/>`],
      trendangle: [['[data-name*="TrendAngle" i] svg', '[aria-label*="Trend angle" i] svg'], `<line x1="7" y1="21" x2="23" y2="21"/><line x1="8.4" y1="19.6" x2="20" y2="8"/><circle cx="7" cy="21" r="2"/><circle cx="20" cy="8" r="2"/><path d="M14 21a7 7 0 00-2-5"/>`],
      hline: [['[data-name*="HorzLine" i] svg', '[aria-label*="Horizontal line" i] svg'], `<line x1="4" y1="14" x2="12" y2="14"/><line x1="16" y1="14" x2="24" y2="14"/><circle cx="14" cy="14" r="2"/>`],
      hray: [['[data-name*="HorzRay" i] svg', '[aria-label*="Horizontal ray" i] svg'], `<circle cx="7" cy="14" r="2"/><line x1="9" y1="14" x2="23.5" y2="14"/>`],
      vline: [['[data-name*="VertLine" i] svg', '[aria-label*="Vertical line" i] svg'], `<line x1="14" y1="4" x2="14" y2="12"/><line x1="14" y1="16" x2="14" y2="24"/><circle cx="14" cy="14" r="2"/>`],
      cross: [['[data-name*="CrossLine" i] svg', '[aria-label*="Crossline" i] svg'], `<line x1="4" y1="14" x2="12" y2="14"/><line x1="16" y1="14" x2="24" y2="14"/><line x1="14" y1="4" x2="14" y2="12"/><line x1="14" y1="16" x2="14" y2="24"/><circle cx="14" cy="14" r="2"/>`],
      channel: [['[data-name*="ParallelChannel" i] svg', '[aria-label*="Parallel channel" i] svg'], `<line x1="8" y1="16" x2="19" y2="6"/><line x1="9" y1="22" x2="20" y2="12"/><circle cx="6.5" cy="17.5" r="1.8"/><circle cx="20.5" cy="5" r="1.8"/><circle cx="12.5" cy="19" r="1.8"/>`],
      flatchannel: [['[data-name*="FlatBottom" i] svg', '[aria-label*="Flat top" i] svg'], `<line x1="6" y1="9" x2="22" y2="13"/><line x1="6" y1="20" x2="22" y2="20"/><circle cx="6" cy="9" r="1.7"/><circle cx="22" cy="13" r="1.7"/><circle cx="14" cy="20" r="1.7"/>`],
      disjointchannel: [['[data-name*="DisjointAngle" i] svg', '[aria-label*="Disjoint channel" i] svg'], `<line x1="6" y1="10" x2="22" y2="6"/><line x1="6" y1="18" x2="22" y2="22"/><circle cx="6" cy="10" r="1.7"/><circle cx="22" cy="6" r="1.7"/><circle cx="14" cy="20" r="1.7"/>`],
      regression: [['[data-name*="RegressionTrend" i] svg', '[aria-label*="Regression trend" i] svg'], `<line x1="5" y1="14" x2="23" y2="7"/><line x1="5" y1="21" x2="23" y2="14"/><line x1="5" y1="17.5" x2="23" y2="10.5" stroke-dasharray="2 2"/>`],
      pitchfork: [['[data-name*="Pitchfork" i] svg', '[aria-label="Pitchfork" i] svg'], `<line x1="6" y1="22" x2="21" y2="7"/><line x1="10" y1="8" x2="20" y2="18"/><circle cx="6" cy="22" r="1.8"/><circle cx="11.5" cy="9.5" r="1.8"/><circle cx="18.5" cy="16.5" r="1.8"/>`],
      schiff: [['[data-name*="SchiffPitchfork" i] svg', '[aria-label="Schiff pitchfork" i] svg'], `<line x1="6" y1="15" x2="22" y2="7"/><line x1="11" y1="9" x2="20" y2="18"/><circle cx="6" cy="21" r="1.7"/><circle cx="11" cy="9" r="1.7"/><circle cx="20" cy="18" r="1.7"/>`],
      modschiff: [['[data-name*="SchiffPitchfork2" i] svg', '[aria-label*="Modified Schiff" i] svg'], `<line x1="8.5" y1="15" x2="22" y2="7"/><line x1="11" y1="9" x2="20" y2="18"/><circle cx="6" cy="21" r="1.7"/><circle cx="11" cy="9" r="1.7"/><circle cx="20" cy="18" r="1.7"/>`],
      inside: [['[data-name*="InsidePitchfork" i] svg', '[aria-label*="Inside pitchfork" i] svg'], `<line x1="8" y1="14" x2="22" y2="10"/><line x1="6" y1="9" x2="10" y2="19"/><circle cx="6" cy="9" r="1.7"/><circle cx="10" cy="19" r="1.7"/><circle cx="20" cy="10.5" r="1.7"/>`],
      fibo: [['[data-name*="FibRetracement" i] svg', '[aria-label*="Fib retracement" i] svg'], `<line x1="5" y1="7.5" x2="18.5" y2="7.5"/><line x1="22" y1="7.5" x2="23.5" y2="7.5"/><circle cx="20.2" cy="7.5" r="1.8"/><line x1="5" y1="12" x2="23.5" y2="12"/><line x1="5" y1="16.5" x2="23.5" y2="16.5"/><line x1="5" y1="21" x2="7.2" y2="21"/><line x1="10.8" y1="21" x2="23.5" y2="21"/><circle cx="9" cy="21" r="1.8"/>`],
      fibext: [['[data-name*="FibExtension" i] svg', '[aria-label*="Trend-based fib extension" i] svg'], `<polyline points="8.5 11.5 18.5 6.5 11.5 14"/><circle cx="7" cy="12.5" r="1.8"/><circle cx="20" cy="6" r="1.8"/><circle cx="10" cy="15" r="1.8"/><line x1="12" y1="15" x2="23.5" y2="15"/><line x1="6" y1="19" x2="23.5" y2="19"/><line x1="6" y1="23" x2="23.5" y2="23"/>`],
      fibchannel: [['[data-name*="FibChannel" i] svg', '[aria-label*="Fib channel" i] svg'], `<line x1="6" y1="18" x2="21" y2="8"/><line x1="6" y1="22" x2="21" y2="12"/><line x1="6" y1="13" x2="21" y2="4"/><circle cx="6" cy="18" r="1.6"/><circle cx="21" cy="8" r="1.6"/>`],
      fibfan: [['[data-name*="FibSpeedResistanceFan" i] svg', '[aria-label*="Fib speed resistance fan" i] svg'], `<rect x="6" y="7" width="16" height="14"/><line x1="6" y1="21" x2="22" y2="7"/><line x1="6" y1="21" x2="22" y2="13"/><line x1="6" y1="21" x2="14" y2="7"/>`],
      fibarcs: [['[data-name*="FibSpeedResistanceArcs" i] svg', '[aria-label*="Fib speed resistance arcs" i] svg'], `<line x1="6" y1="20" x2="18" y2="10"/><path d="M9 21a9 9 0 0112-8"/><path d="M12 21a6 6 0 018-5"/>`],
      fibcircles: [['[data-name*="FibCircles" i] svg', '[aria-label*="Fib circles" i] svg'], `<circle cx="14" cy="14" r="8"/><circle cx="14" cy="14" r="4.5"/><circle cx="14" cy="14" r="1.5"/>`],
      fibspiral: [['[data-name*="FibSpiral" i] svg', '[aria-label*="Fib spiral" i] svg'], `<path d="M14 14a2 2 0 012 2 4 4 0 01-4 4 6 6 0 01-6-6 8 8 0 018-8 10 10 0 0110 10"/>`],
      fibwedge: [['[data-name*="FibWedge" i] svg', '[aria-label*="Fib wedge" i] svg'], `<line x1="6" y1="21" x2="22" y2="8"/><line x1="6" y1="21" x2="22" y2="21"/><path d="M13 21a7 7 0 00-2.5-5.3"/><path d="M18 21a12 12 0 00-4.2-9.2"/>`],
      fibtimeext: [['[data-name*="TrendBasedFibTime" i] svg', '[aria-label*="Trend-based fib time" i] svg'], `<line x1="6" y1="5" x2="6" y2="23"/><line x1="12" y1="5" x2="12" y2="23"/><line x1="16" y1="5" x2="16" y2="23"/><line x1="22" y1="5" x2="22" y2="23"/><polyline points="6 14 12 9 16 17" stroke-width="1.2"/>`],
      sector: [['[data-name*="Sector" i] svg', '[aria-label="Sector" i] svg'], `<path d="M7 20L7 7a13 13 0 0113 13z"/>`],
      xabcd: [['[data-name*="5PointsPattern" i] svg', '[aria-label*="XABCD" i] svg'], `<polyline points="5 19 9.5 8 14.5 17 19.5 6 23.5 15"/>`],
      cypher: [['[data-name*="Cypher" i] svg', '[aria-label*="Cypher" i] svg'], `<polyline points="5 19 9.5 8 14.5 17 19.5 5 23.5 14"/>`],
      abcd: [['[data-name*="ABCD" i] svg', '[aria-label*="ABCD" i] svg'], `<polyline points="6 19 11 8 16 17 22 6"/>`],
      headshoulders: [['[data-name*="HeadAndShoulders" i] svg', '[aria-label*="Head and shoulders" i] svg'], `<polyline points="4 19 8 12 11 16 14 6 17 16 20 12 24 19"/>`],
      threedrives: [['[data-name*="ThreeDrives" i] svg', '[aria-label*="Three drives" i] svg'], `<polyline points="4 18 8 12 11 16 14 9 17 14 20 6 24 12"/>`],
      elliott12345: [['[data-name*="ElliottImpulse" i] svg', '[aria-label*="Elliott impulse" i] svg'], `<polyline points="4 20 8 11 11 15 16 6 19 11 24 4"/>`],
      elliottabc: [['[data-name*="ElliottCorrection" i] svg', '[aria-label*="Elliott correction" i] svg'], `<polyline points="6 8 12 18 17 11 22 21"/>`],
      elliottabcde: [['[data-name*="ElliottTriangle" i] svg', '[aria-label*="Elliott triangle" i] svg'], `<polyline points="5 8 10 20 14 10 18 18 22 12 24 15"/>`],
      elliottwxy: [['[data-name*="ElliottDouble" i] svg', '[aria-label*="Elliott double" i] svg'], `<polyline points="6 9 12 18 17 11 22 20"/>`],
      elliottwxyxz: [['[data-name*="ElliottTriple" i] svg', '[aria-label*="Elliott triple" i] svg'], `<polyline points="4 10 8 18 12 12 16 19 20 13 24 20"/>`],
      anchoredvwap: [['[data-name*="AnchoredVWAP" i] svg', '[aria-label*="Anchored VWAP" i] svg'], `<path d="M5 17c4-4 7-1 11-5s4-3 7-6"/><circle cx="5" cy="17" r="1.8"/>`],
      barspattern: [['[data-name*="BarsPattern" i] svg', '[aria-label*="Bars pattern" i] svg'], `<line x1="8" y1="8" x2="8" y2="20"/><line x1="14" y1="6" x2="14" y2="18"/><line x1="20" y1="10" x2="20" y2="22"/>`],
      ghostfeed: [['[data-name*="GhostFeed" i] svg', '[aria-label*="Ghost feed" i] svg'], `<line x1="8" y1="10" x2="8" y2="20" stroke-dasharray="2 2"/><line x1="14" y1="7" x2="14" y2="17" stroke-dasharray="2 2"/><line x1="20" y1="11" x2="20" y2="21" stroke-dasharray="2 2"/>`],
      pitchfan: [['[data-name*="Pitchfan" i] svg', '[aria-label*="Pitchfan" i] svg'], `<line x1="6" y1="21" x2="22" y2="7"/><line x1="6" y1="21" x2="22" y2="14"/><line x1="6" y1="21" x2="14" y2="6"/><circle cx="6" cy="21" r="1.7"/>`],
      fibtime: [['[data-name*="FibTime" i] svg', '[aria-label*="Fib time zone" i] svg'], `<line x1="7.5" y1="5" x2="7.5" y2="23"/><line x1="11.5" y1="5" x2="11.5" y2="23"/><line x1="16" y1="5" x2="16" y2="23"/><line x1="21" y1="5" x2="21" y2="23"/><circle cx="7.5" cy="11" r="1.8"/><circle cx="16" cy="17" r="1.8"/>`],
      gannbox: [['[data-name*="GannSquare" i] svg', '[aria-label*="Gann box" i] svg'], `<rect x="6" y="6" width="16" height="16"/><line x1="6" y1="11.3" x2="22" y2="11.3"/><line x1="6" y1="16.7" x2="22" y2="16.7"/><line x1="11.3" y1="6" x2="11.3" y2="22"/><line x1="16.7" y1="6" x2="16.7" y2="22"/><circle cx="6" cy="22" r="2" fill="#181a20"/><circle cx="22" cy="6" r="2" fill="#181a20"/>`],
      gannfixed: [['[data-name*="GannFixed" i] svg', '[aria-label*="Gann square fixed" i] svg'], `<rect x="6" y="6" width="16" height="16"/><path d="M6 22A16 16 0 0122 6"/><line x1="6" y1="22" x2="22" y2="6"/><line x1="6" y1="14" x2="22" y2="14"/>`],
      gannsquare: [['[data-name*="GannComplex" i] svg', '[aria-label="Gann square" i] svg'], `<rect x="6" y="6" width="16" height="16"/><path d="M6 22A16 16 0 0122 6"/><line x1="6" y1="22" x2="22" y2="6"/><line x1="14" y1="6" x2="14" y2="22"/>`],
      gannfan: [['[data-name*="GannFan" i] svg', '[aria-label*="Gann fan" i] svg'], `<line x1="7.5" y1="20.5" x2="22" y2="6"/><line x1="7.5" y1="20.5" x2="23" y2="13"/><line x1="7.5" y1="20.5" x2="14" y2="5"/><circle cx="6" cy="22" r="2"/><circle cx="17" cy="11" r="1.8"/>`],
      cyclic: [['[data-name*="Cyclic" i] svg', '[aria-label*="Cyclic lines" i] svg'], `<line x1="7.5" y1="5" x2="7.5" y2="23"/><line x1="14" y1="5" x2="14" y2="23"/><line x1="20.5" y1="5" x2="20.5" y2="23"/><circle cx="7.5" cy="14" r="1.8"/><circle cx="14" cy="14" r="1.8"/>`],
      timecycles: [['[data-name*="TimeCycles" i] svg', '[aria-label*="Time cycles" i] svg'], `<path d="M5 17a4.5 4.5 0 019 0"/><path d="M14 17a4.5 4.5 0 019 0"/><circle cx="5" cy="17" r="1.5"/><circle cx="14" cy="17" r="1.5"/>`],
      sineline: [['[data-name*="SineLine" i] svg', '[aria-label*="Sine line" i] svg'], `<path d="M5 14c3-7 6-7 9 0s6 7 9 0"/><circle cx="5" cy="14" r="1.5"/><circle cx="23" cy="14" r="1.5"/>`],
      box: [['[data-name*="Rectangle" i] svg', '[aria-label*="Rectangle" i] svg'], `<rect x="6.5" y="7.5" width="15" height="13"/><circle cx="6.5" cy="7.5" r="2" fill="#181a20"/><circle cx="21.5" cy="7.5" r="2" fill="#181a20"/><circle cx="6.5" cy="20.5" r="2" fill="#181a20"/><circle cx="21.5" cy="20.5" r="2" fill="#181a20"/>`],
      rotatedrect: [['[data-name*="RotatedRectangle" i] svg', '[aria-label*="Rotated rectangle" i] svg'], `<polygon points="14,5 22,13 14,21 6,13"/><circle cx="14" cy="5" r="1.8" fill="#181a20"/><circle cx="22" cy="13" r="1.8" fill="#181a20"/><circle cx="14" cy="21" r="1.8" fill="#181a20"/>`],
      circle: [['[data-name*="Circle" i] svg', '[aria-label*="Circle" i] svg'], `<circle cx="14" cy="14" r="8"/><circle cx="14" cy="6" r="1.8" fill="#181a20"/>`],
      ellipse: [['[data-name*="Ellipse" i] svg', '[aria-label*="Ellipse" i] svg'], `<ellipse cx="14" cy="14" rx="9" ry="5.5"/><circle cx="5" cy="14" r="1.8" fill="#181a20"/><circle cx="23" cy="14" r="1.8" fill="#181a20"/>`],
      triangle: [['[data-name*="Triangle" i] svg', '[aria-label*="Triangle" i] svg'], `<polygon points="14,6 22,21 6,21"/><circle cx="14" cy="6" r="1.8" fill="#181a20"/><circle cx="22" cy="21" r="1.8" fill="#181a20"/><circle cx="6" cy="21" r="1.8" fill="#181a20"/>`],
      arc: [['[data-name*="Arc" i] svg', '[aria-label="Arc" i] svg'], `<path d="M6 20A14 14 0 0 0 20 6"/><line x1="6" y1="20" x2="20" y2="6" stroke-dasharray="2 2"/><circle cx="6" cy="20" r="1.8" fill="#181a20"/><circle cx="20" cy="6" r="1.8" fill="#181a20"/>`],
      curve: [['[data-name*="Bezier" i] svg', '[data-name*="Curve" i] svg', '[aria-label="Curve" i] svg'], `<path d="M6 21Q9 8 22 7"/><circle cx="6" cy="21" r="1.8" fill="#181a20"/><circle cx="10" cy="10" r="1.8" fill="#181a20"/><circle cx="22" cy="7" r="1.8" fill="#181a20"/>`],
      doublecurve: [['[data-name*="DoubleCurve" i] svg', '[aria-label*="Double curve" i] svg'], `<path d="M6 21C6 11 22 17 22 7"/><circle cx="6" cy="21" r="1.8" fill="#181a20"/><circle cx="22" cy="7" r="1.8" fill="#181a20"/>`],
      path: [['[data-name*="Path" i] svg', '[aria-label="Path" i] svg'], `<polyline points="6 20 11 10 17 16 22 7"/><polyline points="18 7 22 7 22 11"/><circle cx="6" cy="20" r="1.8" fill="#181a20"/><circle cx="11" cy="10" r="1.8" fill="#181a20"/><circle cx="17" cy="16" r="1.8" fill="#181a20"/>`],
      polyline: [['[data-name*="Polyline" i] svg', '[aria-label="Polyline" i] svg'], `<polyline points="7 19 10 9 18 11 20 19 11 21"/><circle cx="7" cy="19" r="1.6" fill="#181a20"/><circle cx="10" cy="9" r="1.6" fill="#181a20"/><circle cx="18" cy="11" r="1.6" fill="#181a20"/><circle cx="20" cy="19" r="1.6" fill="#181a20"/>`],
      brush: [['[data-name*="Brush" i] svg', '[aria-label*="Brush" i] svg'], `<path d="M19 5l4 4-9.5 9.5c-1.5 1.5-4.5 2-6 1 .5-1.5 1-4.5 2.5-6L19 5z"/>`],
      highlighter: [['[data-name*="Highlighter" i] svg', '[aria-label*="Highlighter" i] svg'], `<path d="M16 5l7 7-9 9H7v-7l9-9z"/><line x1="5" y1="23" x2="23" y2="23"/>`],
      pattern: [['[data-name*="XABCD" i] svg', '[aria-label*="XABCD" i] svg'], `<polyline points="5 19 9.5 8 14.5 17 19.5 6 23.5 15"/><circle cx="5" cy="19" r="1.6" fill="#181a20"/><circle cx="9.5" cy="8" r="1.6" fill="#181a20"/><circle cx="14.5" cy="17" r="1.6" fill="#181a20"/><circle cx="19.5" cy="6" r="1.6" fill="#181a20"/>`],
      long: [['[data-name*="RiskRewardLong" i] svg', '[aria-label*="Long position" i] svg'], `<line x1="5.5" y1="7" x2="22.5" y2="7"/><line x1="5.5" y1="14" x2="22.5" y2="14"/><line x1="5.5" y1="21" x2="22.5" y2="21"/><circle cx="5.5" cy="7" r="1.8" fill="#181a20"/><circle cx="5.5" cy="21" r="1.8" fill="#181a20"/><path d="M12.5 10.5v5.5h3" stroke-width="1.4"/>`],
      short: [['[data-name*="RiskRewardShort" i] svg', '[aria-label*="Short position" i] svg'], `<line x1="5.5" y1="7" x2="22.5" y2="7"/><line x1="5.5" y1="14" x2="22.5" y2="14"/><line x1="5.5" y1="21" x2="22.5" y2="21"/><circle cx="5.5" cy="7" r="1.8" fill="#181a20"/><circle cx="5.5" cy="21" r="1.8" fill="#181a20"/><path d="M15.5 11.2c0-.7-.7-1-1.5-1s-1.5.4-1.5 1c0 1.4 3 1.1 3 2.6 0 .7-.7 1.2-1.5 1.2s-1.5-.4-1.5-1.1" stroke-width="1.3"/>`],
      forecast: [['[data-name*="Forecast" i] svg', '[aria-label*="Position forecast" i] svg'], `<path d="M6 19Q18 19 21 7"/><circle cx="6" cy="19" r="1.8"/><circle cx="21" cy="7" r="1.8"/>`],
      frvp: [['[data-name*="FixedRangeVolumeProfile" i] svg', '[aria-label*="Fixed range volume" i] svg'], `<line x1="6" y1="5" x2="6" y2="23"/><rect x="7" y="7" width="8" height="2.5"/><rect x="7" y="11" width="14" height="2.5"/><rect x="7" y="15" width="10" height="2.5"/><rect x="7" y="19" width="6" height="2.5"/>`],
      anchoredvp: [['[data-name*="AnchoredVolumeProfile" i] svg', '[aria-label*="Anchored volume" i] svg'], `<line x1="6" y1="5" x2="6" y2="23"/><circle cx="6" cy="14" r="2"/><rect x="14" y="7" width="8" height="2.5"/><rect x="10" y="11" width="12" height="2.5"/><rect x="13" y="15" width="9" height="2.5"/>`],
      measure: [['[data-name*="PriceRange" i] svg', '[aria-label*="Price range" i] svg'], `<line x1="14" y1="5" x2="14" y2="23"/><polyline points="10.5 8.5 14 5 17.5 8.5"/><polyline points="10.5 19.5 14 23 17.5 19.5"/>`],
      daterange: [['[data-name*="DateRange" i] svg', '[aria-label*="Date range" i] svg'], `<line x1="5" y1="14" x2="23" y2="14"/><polyline points="8.5 10.5 5 14 8.5 17.5"/><polyline points="19.5 10.5 23 14 19.5 17.5"/>`],
      sessions: [[], `<rect x="4" y="9" width="7" height="10" rx="1"/><rect x="13" y="6" width="5" height="8" rx="1"/><rect x="19.5" y="11" width="4.5" height="9" rx="1"/>`],
      autolevels: [[], `<line x1="4" y1="8" x2="24" y2="8" stroke-dasharray="3 2"/><line x1="4" y1="20" x2="24" y2="20" stroke-dasharray="3 2"/><polyline points="5 17 10 12 14 15 19 10 23 13"/>`],
      autofvg: [[], `<rect x="4" y="6" width="20" height="5" rx="1"/><rect x="4" y="17" width="14" height="5" rx="1" stroke-dasharray="3 2"/><line x1="8" y1="3" x2="8" y2="25"/>`],
      datepricerange: [['[data-name*="DateAndPrice" i] svg', '[aria-label*="Date and price" i] svg'], `<rect x="6" y="6" width="16" height="16"/><line x1="6" y1="22" x2="22" y2="6"/>`],
      text: [['[data-name*="LineToolText" i] svg', '[aria-label="Text" i] svg'], `<path d="M8 7h12M14 7v14M10.5 21h7"/>`],
      textnote: [['[data-name*="TextNote" i] svg', '[aria-label*="Text note" i] svg'], `<circle cx="6.5" cy="20.5" r="2"/><line x1="8" y1="19" x2="14" y2="13"/><rect x="13" y="6.5" width="10.5" height="8" rx="2"/>`],
      pricenote: [['[data-name*="PriceNote" i] svg', '[aria-label*="Price note" i] svg'], `<circle cx="6.5" cy="20.5" r="2"/><line x1="8" y1="19" x2="14" y2="13"/><rect x="13" y="7" width="10" height="7" rx="2"/><line x1="15.5" y1="10.5" x2="20.5" y2="10.5"/>`],
      note: [['[data-name*="LineToolNote" i] svg', '[aria-label="Note" i] svg'], `<path d="M14 23s-5.5-5.6-5.5-10a5.5 5.5 0 1111 0c0 4.4-5.5 10-5.5 10z"/><circle cx="14" cy="13" r="2"/>`],
      table: [['[data-name*="LineToolTable" i] svg', '[aria-label="Table" i] svg'], `<rect x="5.5" y="6.5" width="17" height="15" rx="1.5"/><line x1="5.5" y1="11.5" x2="22.5" y2="11.5"/><line x1="5.5" y1="16.5" x2="22.5" y2="16.5"/><line x1="11.5" y1="6.5" x2="11.5" y2="21.5"/><line x1="17" y1="6.5" x2="17" y2="21.5"/>`],
      callout: [['[data-name*="Callout" i] svg', '[aria-label*="Callout" i] svg'], `<path d="M5.5 6.5h17v11h-11l-4 4v-4h-2z"/>`],
      comment: [['[data-name*="LineToolComment" i] svg', '[aria-label="Comment" i] svg'], `<path d="M6 19.5V12a6 6 0 016-6h4a6 6 0 016 6v1.5a6 6 0 01-6 6H6z"/>`],
      pricelabel: [['[data-name*="PriceLabel" i] svg', '[aria-label*="Price label" i] svg'], `<path d="M5.5 14l5.5-5.5h11.5v11H11l-5.5-5.5z"/><circle cx="11" cy="14" r="1.5"/>`],
      signpost: [['[data-name*="Signpost" i] svg', '[aria-label*="Signpost" i] svg'], `<rect x="6.5" y="6.5" width="15" height="8.5" rx="2"/><line x1="14" y1="15" x2="14" y2="23"/>`],
      flag: [['[data-name*="FlagMark" i] svg', '[aria-label*="Flag" i] svg'], `<line x1="8.5" y1="6.5" x2="8.5" y2="22.5"/><path d="M8.5 7.5h11l-2.5 3.5 2.5 3.5h-11"/>`],
      arrow: [['[data-name*="LineToolArrow" i] svg', '[aria-label="Arrow" i] svg'], `<line x1="7" y1="21" x2="21" y2="7"/><polyline points="14.5 7 21 7 21 13.5"/>`],
      arrowup: [['[data-name*="ArrowMarkUp" i] svg', '[aria-label*="Arrow mark up" i] svg'], `<line x1="14" y1="22" x2="14" y2="6"/><polyline points="8.5 11.5 14 6 19.5 11.5"/>`],
      arrowdown: [['[data-name*="ArrowMarkDown" i] svg', '[aria-label*="Arrow mark down" i] svg'], `<line x1="14" y1="6" x2="14" y2="22"/><polyline points="8.5 16.5 14 22 19.5 16.5"/>`],
      eraser: [['[data-name*="Eraser" i] svg', '[aria-label*="Eraser" i] svg'], `<path d="M7 20.5h14M6.5 15.5l7-7 6 6-5 5H9l-2.5-4z"/>`],
    };
    const def = map[toolId];
    return def ? tvIcon(def[0], def[1], 17) : `<svg width="17" height="17" viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="1.25"><circle cx="14" cy="14" r="5"/></svg>`;
  }
