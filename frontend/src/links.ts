import { Platform, Share } from "react-native";
import * as Clipboard from "expo-clipboard";
import * as WebBrowser from "expo-web-browser";
import { trackEvent } from "@/src/api";

export const SITE = "https://parolaviva.art";
export const ATTRIBUTION = "Bibbia Martini — parolaviva.art";
// Codice sorgente dell'app e del servizio API (GNU GPL v3.0).
export const SOURCE_REPO = "https://github.com/gnovelli/parolaviva-app";

export function trackedLink(link: string, medium: string, campaign = "quotidiano"): string {
  const sep = link.includes("?") ? "&" : "?";
  return `${link}${sep}utm_source=parolaviva_app&utm_medium=${medium}&utm_campaign=${campaign}`;
}

// Link senza protocollo e query, come stampato sulla card.
export function shortLink(link: string): string {
  return link.replace(/^https?:\/\//, "").split(/[?#]/)[0];
}

// Apre un link che non è di parolaviva.art: nessun parametro UTM e nessun conteggio.
export async function openExternal(url: string): Promise<void> {
  if (Platform.OS === "web") {
    window.open(url, "_blank");
    return;
  }
  await WebBrowser.openBrowserAsync(url);
}

export async function openSite(link: string, target: string): Promise<void> {
  trackEvent("outbound", target);
  const url = trackedLink(link, "app_click", target);
  if (Platform.OS === "web") {
    window.open(url, "_blank");
    return;
  }
  await WebBrowser.openBrowserAsync(url);
}

export type ShareOutcome = "shared" | "copied" | "dismissed";

async function copyToClipboard(message: string): Promise<"copied"> {
  await Clipboard.setStringAsync(message);
  return "copied";
}

export async function shareText(message: string, target: string): Promise<ShareOutcome> {
  let outcome: ShareOutcome;
  try {
    if (Platform.OS === "web" && typeof navigator !== "undefined" && !navigator.share) {
      outcome = await copyToClipboard(message);
    } else {
      const res = await Share.share({ message });
      outcome = res.action === Share.dismissedAction ? "dismissed" : "shared";
    }
  } catch {
    outcome = await copyToClipboard(message);
  }
  if (outcome !== "dismissed") trackEvent("share", target);
  return outcome;
}
