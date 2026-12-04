// L'orientamento "portrait" fa dedurre ad Android il requisito android.hardware.screen.portrait,
// che esclude da Google Play tablet, Chromebook e Android XR. Lo dichiariamo facoltativo:
// l'app resta in verticale dove possibile, ma si installa ovunque.
const { withAndroidManifest } = require("expo/config-plugins");

const FEATURES = ["android.hardware.screen.portrait", "android.hardware.screen.landscape"];

module.exports = function withOptionalScreenFeatures(config) {
  return withAndroidManifest(config, (cfg) => {
    const manifest = cfg.modResults.manifest;
    const features = (manifest["uses-feature"] ??= []);
    for (const name of FEATURES) {
      const existing = features.find((f) => f.$?.["android:name"] === name);
      if (existing) existing.$["android:required"] = "false";
      else features.push({ $: { "android:name": name, "android:required": "false" } });
    }
    return cfg;
  });
};
