'use client';

import { EDITORIAL_IMAGE_PLACEHOLDER, editorialImageSources } from '../lib/editorial-images';

const CARD_WIDTHS = [320, 480, 640, 960] as const;
const HERO_WIDTHS = [480, 640, 960, 1280, 1600] as const;
const SMALL_WIDTHS = [96, 160, 240, 320] as const;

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
  function retry(image: HTMLImageElement) {
    if (image.getAttribute('srcset')) {
      image.removeAttribute('srcset');
      image.removeAttribute('sizes');
      image.src = sources.original;
    } else if (image.getAttribute('src') !== EDITORIAL_IMAGE_PLACEHOLDER &&
      !image.src.endsWith(EDITORIAL_IMAGE_PLACEHOLDER)) {
      image.src = EDITORIAL_IMAGE_PLACEHOLDER;
    }
  }
  // The aspect-ratio wrapper already reserves the exact rendered card geometry.
  // If a generated CDN size is unavailable, retry the unchanged original.
  // eslint-disable-next-line @next/next/no-img-element
  return <img
    src={sources.src}
    srcSet={sources.srcSet}
    sizes={sources.srcSet ? sizes : undefined}
    alt={alt}
    className={className}
    loading={priority ? 'eager' : 'lazy'}
    fetchPriority={priority ? 'high' : undefined}
    decoding="async"
    onError={event => retry(event.currentTarget)}
    ref={image => {
      // An SSR-emitted image may fail before React attaches the error handler.
      if (image?.complete && image.naturalWidth === 0) retry(image);
    }}
  />;
}
