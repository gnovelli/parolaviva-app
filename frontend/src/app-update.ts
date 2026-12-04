import { useEffect, useState } from "react";
import { Platform } from "react-native";
import { addUpdateListener, checkForUpdate, startUpdate } from "expo-in-app-updates";

// Aggiornamenti in-app di Google Play (solo Android, solo app installata da Play).
// Il controllo parte una volta per avvio e parla solo con Google Play sul telefono:
// a parolaviva.art non arriva nulla. "Non ora" vale fino alla prossima apertura: niente viene salvato.

export type UpdateState = "none" | "available" | "downloading" | "dismissed";

let state: UpdateState = "none";
let checked = false;
const listeners = new Set<(s: UpdateState) => void>();

function set(next: UpdateState) {
  state = next;
  listeners.forEach((l) => l(next));
}

async function checkOnce() {
  if (checked || Platform.OS !== "android") return;
  checked = true;
  try {
    const info = await checkForUpdate();
    if (!info.updateAvailable) return;
    // Aggiornamento obbligatorio (priorità alta su Play) o già iniziato: Play lo gestisce subito.
    if (info.updateInProgress || info.serverUpdateType === "IMMEDIATE") {
      await startUpdate(info.immediateAllowed ? true : undefined);
      return;
    }
    set("available");
  } catch {
    // Nessun Play Store, app non installata da Play, rete assente: nessun avviso.
  }
}

export async function acceptUpdate(): Promise<void> {
  try {
    const started = await startUpdate(false);
    // Scaricato l'aggiornamento, Play lo installa e riavvia l'app.
    set(started ? "downloading" : "none");
  } catch {
    set("none");
  }
}

export function dismissUpdate(): void {
  set("dismissed");
}

export function useAppUpdate(): UpdateState {
  const [s, setS] = useState(state);
  useEffect(() => {
    listeners.add(setS);
    void checkOnce();
    const offCancel = addUpdateListener("updateCancelled", () => set("dismissed"));
    return () => {
      listeners.delete(setS);
      offCancel();
    };
  }, []);
  return s;
}
