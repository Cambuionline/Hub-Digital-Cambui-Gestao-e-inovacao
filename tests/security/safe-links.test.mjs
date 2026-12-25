import test from 'node:test';
import assert from 'node:assert/strict';
import {safeInternalPath} from '../../lib/safe-internal-path.ts';
import {safeLogoUrl} from '../../lib/safe-logo-url.ts';

test('reject browser-normalized external and script links',()=>{
 for(const value of ['//evil.invalid','/\t/evil.invalid','/\\evil.invalid','javascript:alert(1)','/%2f%2fevil.invalid','/%252f%252fevil.invalid','/a\nb'])
  assert.equal(safeInternalPath(value),null,value);
 assert.equal(safeInternalPath('/agenda?categoria=evento'),'/agenda?categoria=evento');
});
test('logo URLs cannot direct browsers to arbitrary hosts',()=>{
 for(const value of ['https://res.cloudinary.com.evil.invalid/a','https://user@res.cloudinary.com/a','http://res.cloudinary.com/a','https://evil.invalid/a'])
  assert.equal(safeLogoUrl(value),'');
 assert.equal(safeLogoUrl('https://res.cloudinary.com/demo/image/upload/a.webp'),'https://res.cloudinary.com/demo/image/upload/a.webp');
});
