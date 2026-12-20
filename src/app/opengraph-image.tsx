import { linkPreview, PREVIEW_ALT, PREVIEW_SIZE } from "./_icons/link-preview";

export const alt = PREVIEW_ALT;
export const size = PREVIEW_SIZE;
export const contentType = "image/png";

/** The link preview (Open Graph): the neutral logo on charcoal. */
export default function OpenGraphImage() {
  return linkPreview();
}
