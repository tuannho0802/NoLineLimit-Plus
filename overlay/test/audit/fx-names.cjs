// Add-on functions exposed to unit tests as H.o.fx.<name>.
module.exports = [
  "feat", "FEATURES", "isToolEnabled", "featCfg", "toCsv", "featureHidesShape",
  "alertGate", "formatAlertTemplate", "findMissedAlerts",
  "nextCloseMs", "sessionClock", "fmtLeft",
  "shortcutConflicts", "collectShortcuts",
];
module.exports.push(
  "evaluateTrade", "computeJournalStats", "groupTrades",
  "computePropStatus", "propRiskCap", "propDayKey", "featureHooks",
  "buildTradeBoard", "measurePlusLines", "computeAtr",
);
module.exports.push(
  "detectFvgOb", "mtfRule", "layerHides", "makeSetupTemplate", "placeSetupTemplate",
  "binanceSymbolFor", "buildDailyReport", "lyCfg",
);
