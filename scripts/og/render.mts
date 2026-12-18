import { writeFileSync } from 'node:fs';
const mod = await import('./og.tsx');
const res = mod.default();
const buf = Buffer.from(await res.arrayBuffer());
writeFileSync(process.argv[2], buf);
console.log('bytes', buf.length, 'type', res.headers.get('content-type'));
