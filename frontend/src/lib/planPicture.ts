const LARGEST = 2000 // pixels; enough to read the sizes in a plan
const QUALITY = 0.9

/** The chosen file as a JPEG that is not larger than needed, as a data URL. Photos come out upright. */
export async function preparePicture(file: File): Promise<string> {
  const image = await createImageBitmap(file).catch(() => { throw new Error('This file is not a picture. Use a JPG or PNG of your floor plan.') })
  const scale = Math.min(1, LARGEST / Math.max(image.width, image.height)), canvas = document.createElement('canvas')
  canvas.width = Math.round(image.width * scale)
  canvas.height = Math.round(image.height * scale)
  const pen = canvas.getContext('2d')!
  pen.fillStyle = '#fff' // for pictures that are see-through
  pen.fillRect(0, 0, canvas.width, canvas.height)
  pen.drawImage(image, 0, 0, canvas.width, canvas.height)
  return canvas.toDataURL('image/jpeg', QUALITY)
}
