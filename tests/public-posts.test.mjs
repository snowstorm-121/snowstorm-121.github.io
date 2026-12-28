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

test('navigation sync preserves task and direction labels and only removes the hidden link',async()=>{
  const window={}, origin='https://example.com';
  const parent={querySelector:()=>null,remove(){assert.fail('removed unrelated list ancestor')}};
  const title={textContent:'old'}, task={nextSibling:{nodeType:3,textContent:'old'}}, next={nextSibling:{nodeType:3,textContent:'old →'}};
  function link(selector,span,pathname='/learning/b/'){
    return {selector,origin,pathname,closest:s=>s==='li'?parent:null,
      querySelector:s=>s==='span'?span:null,matches:s=>s==='.article-neighbor.next'&&span===next,
      remove(){this.removed=true}};
  }
  const hidden=link('.archive-index .research-links a',null,'/research/a/');
  const links=[link('.overview-links .note-list a',title),link('.project-notes a',task),link('.article-neighbors a',next),hidden];
  const posts=[{url:'/learning/b/',title:'updated'},{url:'/research/a/',hidden:true}];
  const document={querySelectorAll:s=>links.filter(l=>s.includes(l.selector)),querySelector:()=>null,getElementById:()=>null};
  vm.runInNewContext(read('publications'),{window,AbortSignal,location:{origin},document,fetch:async()=>({ok:true,json:async()=>({posts})})});
  await window.publications;
  assert.equal(title.textContent,'updated');
  assert.equal(task.nextSibling.textContent,'updated');
  assert.equal(next.nextSibling.textContent,'updated →');
  assert.equal(hidden.removed,true);
});

test('research import places cover and project facts before the article',async()=>{
  const window={}, article={parts:['article'],prepend(...nodes){this.parts.unshift(...nodes)},querySelectorAll:()=>[]};
  const doc={querySelector:()=>article,querySelectorAll:s=>['.research-cover','.portfolio-facts'].filter(c=>s.includes(c))};
  class TurndownService {use(){} turndown(el){return el.parts.join(' ')}}
  vm.runInNewContext(read('original'),{window,URL,location:{origin:'https://example.com'},TurndownService,turndownPluginGfm:{},
    DOMParser:class {parseFromString(){return doc}},fetch:async()=>({ok:true,text:async()=>''})});
  assert.equal(await window.originalMarkdown('/research/a/'),'.research-cover .portfolio-facts article');
});
