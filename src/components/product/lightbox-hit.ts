type Box = { left: number; top: number; width: number; height: number };

/**
 * With object-contain the <img> fills the whole viewer, but the photo is painted only in its
 * centred, aspect-correct part. True when the point lies in the empty bands around it.
 */
export function outsidePhoto(box: Box, natural: { width: number; height: number }, x: number, y: number): boolean {
  if (!natural.width || !natural.height || !box.width || !box.height) return false;
  const scale = Math.min(box.width / natural.width, box.height / natural.height);
  const w = natural.width * scale;
  const h = natural.height * scale;
  const left = box.left + (box.width - w) / 2;
  const top = box.top + (box.height - h) / 2;
  return x < left || x > left + w || y < top || y > top + h;
}
