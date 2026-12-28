import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import vm from 'node:vm';
const read = name => readFileSync(new URL('../assets/'+name+'.js',import.meta.url),'utf8');
test('Markdown formats prose, fenced code and tables but never runs embedded HTML or loads comment images',()=>{
  const window={};
  vm.runInNewContext(read('markdown'),{window,markdownit:createRequire(import.meta.url)('../assets/vendor/markdown-it.js')});
  const node={};
  const input='**粗体** <iframe src=x> [x](javascript:alert(1)) ![x](https://example.org/x)\n\n~~~js\n<test>\n~~~\n\n|A|B|\n|-|-|\n|1|2|';
  window.renderMarkdown(node,input);
  assert.match(node.innerHTML,/<strong>粗体/);
  assert.match(node.innerHTML,/<table>/);
  assert.match(node.innerHTML,/&lt;test&gt;/);
  assert.doesNotMatch(node.innerHTML,/<iframe|<img|href="javascript/i);
  window.renderMarkdown(node,input,true);
  assert.match(node.innerHTML,/<img/);
  assert.doesNotMatch(node.innerHTML,/<iframe|href="javascript/i);
});

test('overrides replace stale search matches and hidden originals stay out of the directory',async()=>{
  const window={};
  const changed={url:'/learning/b/',section:'learning',title:'updated',snippet:'revised'};
  const posts=[{url:'/learning/a/',hidden:true},changed];
  vm.runInNewContext(read('publications'),{window,AbortSignal,location:{pathname:'/learning/'},
    document:{querySelectorAll:()=>[],querySelector:()=>null,getElementById:()=>null},fetch:async()=>({ok:true,json:async()=>({posts})})});
  const current=await window.publications;
  const index=['a','b','c'].map(k=>({url:'/learning/'+k+'/'}));
  assert.deepEqual(Array.from(current.merge(index,[changed]),p=>p.url),['/learning/c/','/learning/b/']);
  assert.deepEqual(Array.from(current.merge(index,[]),p=>p.url),['/learning/c/']);
});
