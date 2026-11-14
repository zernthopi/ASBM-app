import { config } from './config.ts'

/** Réduit une photo sur le téléphone (1600 px, WebP ou JPEG) : le stockage gratuit est limité à 1 Go. */
export async function compresserPhoto(fichier: File): Promise<Blob> {
  const { largeur_max_px, qualite_webp } = config.technique.images
  const image = await createImageBitmap(fichier)
  const k = Math.min(1, largeur_max_px / Math.max(image.width, image.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(image.width * k)
  canvas.height = Math.round(image.height * k)
  canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height)
  const essai = (type: string) => new Promise<Blob | null>((ok) => canvas.toBlob(ok, type, qualite_webp))
  const webp = await essai('image/webp')
  if (webp && webp.type === 'image/webp') return webp
  return (await essai('image/jpeg'))!
}
