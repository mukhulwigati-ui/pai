import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import EditorialImage, { retryEditorialImage } from '../components/EditorialImage';

const original = 'https://blogger.googleusercontent.com/img/b/R29vZ2xl/abc/s1600/foto.jpeg';

test('hero preloads WebP source only; fallback img remains responsive and eager', () => {
  const markup = renderToStaticMarkup(createElement(EditorialImage, {
    src: original, alt: 'Original photo', sizes: '360px', priority: true,
  }));
  assert.match(markup, /<link[^>]*rel="preload"[^>]*as="image"[^>]*type="image\/webp"/);
  assert.match(markup, /<link[^>]*imageSrcSet="[^"]*\/w960-rw\//i);
  assert.equal((markup.match(/rel="preload"/g) || []).length, 1);
  assert.match(markup, /<picture[^>]*>/);
  assert.match(markup, /<source[^>]*type="image\/webp"/);
  assert.match(markup, /<img[^>]*src="[^"]*\/w640\/foto.jpeg"/);
  assert.match(markup, /<img[^>]*srcSet="[^"]*\/w960\//i);
  assert.match(markup, /<img[^>]*alt="Original photo"/);
  assert.match(markup, /<img[^>]*loading="eager"/);
  assert.match(markup, /<img[^>]*fetchPriority="high"/i);
});

test('offscreen editorial picture does not preload and unknown URL remains an ordinary image', () => {
  const markup = renderToStaticMarkup(createElement(EditorialImage, {
    src: original, alt: 'Original photo', sizes: '320px',
  }));
  assert.match(markup, /<picture/);
  assert.match(markup, /loading="lazy"/);
  assert.doesNotMatch(markup, /rel="preload"/);
  const unknown = renderToStaticMarkup(createElement(EditorialImage, {
    src: 'https://example.com/image.jpg', alt: 'Unchanged', sizes: '320px',
  }));
  assert.doesNotMatch(unknown, /<picture|<source|srcSet/i);
  assert.match(unknown, /src="https:\/\/example.com\/image.jpg"/);
});

function mockPicture(currentSrc: string) {
  const webpAttributes = new Map([['srcset','webp-candidates']]);
  const imgAttributes = new Map([['srcset','original-candidates'],['sizes','320px'],['src',original.replace('/s1600/','/w640/')]]);
  const node = {
    currentSrc,
    parentElement: {
      tagName: 'PICTURE',
      querySelector: () => ({
        hasAttribute: (name: string) => webpAttributes.has(name),
        removeAttribute: (name: string) => webpAttributes.delete(name),
      }),
    },
    getAttribute: (name: string) => imgAttributes.get(name) || null,
    removeAttribute: (name: string) => imgAttributes.delete(name),
    get src() { return imgAttributes.get('src') || ''; },
    set src(value: string) { imgAttributes.set('src',value); },
  };
  return {node, webpAttributes, imgAttributes};
}

test('failed native WebP retries existing responsive originals, then exact original, then placeholder', () => {
  const m = mockPicture(original.replace('/s1600/','/w640-rw/'));
  retryEditorialImage(m.node as unknown as HTMLImageElement, original);
  assert.equal(m.webpAttributes.has('srcset'),false);
  assert.equal(m.imgAttributes.has('srcset'),true);
  m.node.currentSrc=original.replace('/s1600/','/w640/');
  retryEditorialImage(m.node as unknown as HTMLImageElement, original);
  assert.equal(m.imgAttributes.has('srcset'),false);
  assert.equal(m.node.src,original);
  retryEditorialImage(m.node as unknown as HTMLImageElement, original);
  assert.equal(m.node.src,'/editorial-placeholder.svg');
});

test('failed JPEG on a non-WebP browser retries exact original without an unnecessary WebP step', () => {
  const m = mockPicture(original.replace('/s1600/','/w640/'));
  retryEditorialImage(m.node as unknown as HTMLImageElement, original);
  assert.equal(m.webpAttributes.has('srcset'),false);
  assert.equal(m.imgAttributes.has('srcset'),false);
  assert.equal(m.node.src,original);
});
