import html2canvas from "html2canvas-pro";

export type CapturedImage = { uri: string; width: number; height: number };

// Densità di un telefono Android tipico (xxhdpi): su Android captureRef produce la card a questa scala.
const ANDROID_SCALE = 3;

// Anteprima web dell'immagine che l'app crea su Android: stessa card, rasterizzata in PNG.
export async function captureCardPreview(node: unknown): Promise<CapturedImage> {
  if (!node) throw new Error("Card non pronta");
  const canvas = await html2canvas(node as unknown as HTMLElement, {
    useCORS: true,
    scale: ANDROID_SCALE,
    backgroundColor: null,
    logging: false,
  });
  return { uri: canvas.toDataURL("image/png"), width: canvas.width, height: canvas.height };
}
