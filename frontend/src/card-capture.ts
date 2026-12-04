export type CapturedImage = { uri: string; width: number; height: number };

// Solo il web usa l'anteprima dell'immagine: su Android la card si cattura con captureRef e si condivide.
export async function captureCardPreview(_node: unknown): Promise<CapturedImage> {
  throw new Error("Anteprima disponibile solo sul web");
}
