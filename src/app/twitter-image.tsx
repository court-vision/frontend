import { linkPreview, PREVIEW_ALT, PREVIEW_SIZE } from "./_icons/link-preview";

export const alt = PREVIEW_ALT;
export const size = PREVIEW_SIZE;
export const contentType = "image/png";

/** The link preview on X: the same picture as opengraph-image.tsx. */
export default function TwitterImage() {
  return linkPreview();
}
