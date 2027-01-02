'use client';

import { EDITORIAL_IMAGE_PLACEHOLDER, editorialImageSources } from '../lib/editorial-images';

const CARD_WIDTHS = [320, 480, 640, 960] as const;
const HERO_WIDTHS = [480, 640, 960, 1280, 1600] as const;
const SMALL_WIDTHS = [96, 160, 240, 320] as const;

// Keep recovery separate so both load errors and a failed SSR image can use it.
export function retryEditorialImage(image: HTMLImageElement, original: string) {
  const webpSource = image.parentElement?.tagName === 'PICTURE'
    ? image.parentElement.querySelector('source[type="image/webp"]') : null;
  if (webpSource?.hasAttribute('srcset')) {
    // Disabling only the failed WebP source lets the native picture element
    // select the already-present responsive original-format candidates.
    const failedWebp = !image.currentSrc || /\/w\d+-rw\//.test(image.currentSrc);
    webpSource.removeAttribute('srcset');
    if (failedWebp) return;
  }
  if (image.getAttribute('srcset')) {
    image.removeAttribute('srcset');
    image.removeAttribute('sizes');
    image.src = original;
  } else if (image.getAttribute('src') !== EDITORIAL_IMAGE_PLACEHOLDER &&
    !image.src.endsWith(EDITORIAL_IMAGE_PLACEHOLDER)) {
    image.src = EDITORIAL_IMAGE_PLACEHOLDER;
  }
}

export default function EditorialImage({ src, alt, className, sizes, priority = false, small = false }: {
  src?: string;
  alt: string;
  className?: string;
  sizes: string;
  priority?: boolean;
  small?: boolean;
}) {
  const sources = editorialImageSources(src === '/placeholder.jpg' ? undefined : src,
    small ? SMALL_WIDTHS : priority ? HERO_WIDTHS : CARD_WIDTHS,
    small ? 160 : 640);
  // The aspect-ratio wrapper already reserves the exact rendered card geometry.
  // If a WebP or generated CDN size fails, retain responsive originals and the unchanged photo.
  // eslint-disable-next-line @next/next/no-img-element
  const image = <img
    src={sources.src}
    srcSet={sources.srcSet}
    sizes={sources.srcSet ? sizes : undefined}
    alt={alt}
    className={className}
    loading={priority ? 'eager' : 'lazy'}
    fetchPriority={priority ? 'high' : undefined}
    decoding="async"
    onError={event => retryEditorialImage(event.currentTarget, sources.original)}
    ref={image => {
      // An SSR-emitted image may fail before React attaches the error handler.
      if (image?.complete && image.naturalWidth === 0) retryEditorialImage(image, sources.original);
    }}
  />;

  if (!sources.webpSrcSet) return image;
  return <>
    {/* React suppresses its automatic img preload in a picture. Preload just
        the matching WebP candidates for the visible hero; no JPEG double-load.
        Browsers unable to decode WebP skip this link and use the img srcset. */}
    {priority && <link rel="preload" as="image" type="image/webp"
      imageSrcSet={sources.webpSrcSet} imageSizes={sizes} fetchPriority="high" />}
    <picture className="block w-full h-full">
      <source type="image/webp" srcSet={sources.webpSrcSet} sizes={sizes} />
      {image}
    </picture>
  </>;
}
