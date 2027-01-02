// Only resize public Blogger originals via their own, verified image CDN.
// No image proxy, arbitrary host rewriting, or new paid service is involved.
const BLOGGER_IMAGE_HOST = 'blogger.googleusercontent.com';

export const EDITORIAL_IMAGE_PLACEHOLDER = '/editorial-placeholder.svg';

function bloggerVariant(original: string, width: number, webp = false): string | undefined {
  try {
    const url = new URL(original);
    if (url.protocol !== 'https:' || url.hostname !== BLOGGER_IMAGE_HOST ||
        url.username || url.password || url.port || url.search || url.hash) return;
    // Leave unrecognized URLs alone rather than risking a missing photo.
    // Known Blogger paths: /<image-id>/s1600/<filename>, /s600/, /s16000/.
    if (!/\/(?:s\d+|w\d+)(?=\/[^/]+$)/.test(url.pathname)) return;
    url.pathname = url.pathname.replace(/\/(?:s\d+|w\d+)(?=\/[^/]+$)/, `/w${width}${webp ? '-rw' : ''}`);
    return url.href;
  } catch {
    return undefined;
  }
}

export function editorialImageSources(original: string | undefined, widths: readonly number[], fallbackWidth: number) {
  const fallback = original || EDITORIAL_IMAGE_PLACEHOLDER;
  const candidates = [...new Set(widths)].filter(width => Number.isSafeInteger(width) && width > 0 && width <= 1600).sort((a,b) => a-b);
  const src = bloggerVariant(fallback, fallbackWidth);
  const variants = candidates.flatMap(width => {
    const url = bloggerVariant(fallback, width);
    return url ? [`${url} ${width}w`] : [];
  });
  return {
    original: fallback,
    src: src ?? fallback,
    srcSet: src && variants.length > 0 ? variants.join(', ') : undefined,
    // The -rw variant is Blogger's native WebP output of the identical image.
    // Keep the existing responsive JPEG/PNG source available for old browsers.
    webpSrcSet: src && variants.length > 0 ? candidates.map(width =>
      `${bloggerVariant(fallback, width, true)} ${width}w`).join(', ') : undefined,
  };
}

export const editorialImageSizes = {
  hero: '(min-width: 1024px) 632px, (min-width: 1000px) 968px, calc(100vw - 32px)',
  grid: '(min-width: 1024px) 227px, (min-width: 768px) 30vw, (min-width: 640px) 45vw, calc(100vw - 32px)',
  sidebar: '(min-width: 1024px) 300px, calc(100vw - 32px)',
  category: '(min-width: 1024px) 205px, 31vw',
  split: '(min-width: 1024px) 475px, (min-width: 768px) 48vw, calc(100vw - 32px)',
};

