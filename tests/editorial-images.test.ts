import { test } from 'node:test';
import assert from 'node:assert/strict';
import { editorialImageSources, EDITORIAL_IMAGE_PLACEHOLDER } from '../lib/editorial-images';

const original = 'https://blogger.googleusercontent.com/img/b/R29vZ2xl/abc/s1600/Foto%20Asli.jpeg';
test('Blogger originals use provider-native width variants without altering the photo or filename', () => {
  const result = editorialImageSources(original, [960,320,640,320],640);
  assert.equal(result.original,original);
  assert.equal(result.src,original.replace('/s1600/','/w640/'));
  assert.equal(result.srcSet,[320,640,960].map(w => original.replace('/s1600/',`/w${w}/`) + ` ${w}w`).join(', '));
  for (const segment of ['s16000', 's600', 'w640']) {
    assert.match(editorialImageSources(original.replace('s1600',segment),[480],480).src,/\/w480\//);
  }
});

test('Unrecognized URLs, other hosts, signed URLs, and existing local images stay unchanged', () => {
  for (const src of [
    'https://cdn.example.com/img/s1600/photo.jpg',
    'https://blogger.googleusercontent.com.attacker.example/img/s1600/photo.jpg',
    original + '?token=abc',
    original.replace('s1600','s72-c'),
    '/logo-senyum.png',
  ]) {
    const result = editorialImageSources(src,[320,640],640);
    assert.equal(result.src,src);
    assert.equal(result.srcSet,undefined);
  }
  assert.equal(editorialImageSources(undefined,[320],320).src,EDITORIAL_IMAGE_PLACEHOLDER);
});

test('native WebP variants preserve every format fallback and size descriptor', () => {
  const result = editorialImageSources(original, [960,320,640],640);
  assert.equal(result.webpSrcSet,[320,640,960].map(w => original.replace('/s1600/',`/w${w}-rw/`) + ` ${w}w`).join(', '));
  assert.equal(result.src, original.replace('/s1600/','/w640/'));
  for (const src of ['https://cdn.example.com/img/s1600/photo.jpg', original+'?signed=1', '/logo-senyum.png', undefined]) {
    assert.equal(editorialImageSources(src,[640],640).webpSrcSet,undefined);
  }
});
