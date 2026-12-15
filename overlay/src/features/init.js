  // ===== Add-ons: start-up =====
  refreshFeatureLauncher();
  if (typeof refreshFavBar === "function") refreshFavBar();
  overlayLog("info", "OVERLAY", `Overlay build ${typeof NLL_BUILD !== "undefined" ? NLL_BUILD : "dev"} loaded`);
  logFeatureState("Add-ons on");
