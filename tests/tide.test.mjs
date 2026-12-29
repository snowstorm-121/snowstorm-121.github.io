import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
function setup(){
 const window={};
 vm.runInNewContext(readFileSync('assets/tide.js','utf8'),{window, document:{getElementById(){}}});
 return window.tide;
}
test('anchor moves only for unambiguous matches',()=>{
 const {locate}=setup();
 assert.equal(locate('abcabc',{quote:'abc',position:3}),3);
 assert.equal(locate('abcabc',{quote:'abc',position:2}),-1);
 assert.equal(locate('zabc',{quote:'abc',position:0}),1);
 assert.equal(locate('zzz',{quote:'abc',position:0}),-1);
});
test('constellations only include real reading or bookmarks, sorted by last activity',()=>{
 const {stars}=setup();
 assert.deepEqual(stars([{progress:0,favorite:true},{progress:5,updated:2},{anchor:'a',updated:3}]).map(x=>x.updated),[2,3]);
});

async function article(){
 const window=new EventTarget(), highlights=new Map(), field={value:'draft',maxLength:500,dispatchEvent(){},focus(){},scrollIntoView(){}};
 let token='original';
 function createElement(tag){
  return {tag,value:'',children:[],addEventListener(){},replaceChildren(){},setAttribute(){},append(...nodes){this.children.push(...nodes);},
   remove(){this.removed=true;},close(){this.onclose();},showModal(){}};
 }
 const body=createElement('body');
 const find=(key,n=body)=>n.removed?undefined:n.tag===key||n.textContent===key?n:n.children.map(c=>find(key,c)).find(Boolean);
 const document={body,createElement,getElementById(){},addEventListener(){},removeEventListener(){},querySelector:()=>field,
  createTreeWalker:()=>({nextNode:()=>false})};
 const context={window,document,Event,AbortSignal,confirm:()=>false,NodeFilter:{},CSS:{highlights},Highlight:class{},
  sessionStorage:{getItem:()=>token},fetch:async()=>({ok:true,json:()=>({notes:[{id:1,quote:'text',body:'secret',color:'gold'}]})})};
 vm.runInNewContext(readFileSync('assets/tide.js','utf8'),context);
 await window.tide.margins('/article',{closest(){},after:n=>body.append(n)});
 find('页边批注 · 1').onclick();
 find('编辑').onclick();
 return {window,field,find,highlights,context,change:value=>token=value};
}
test('cancel discard preserves note text or color and leaves public draft untouched',async()=>{
 for(const colorOnly of [false,true]){
  const {find,field,context}=await article();
  if(colorOnly) find('海蓝').onclick();
  else find('textarea').value='private edit';
  find('引用原句到评论').onclick();
  assert.equal(field.value,'draft');
  assert.ok(find('dialog'));
  context.confirm=()=>true;
  find('引用原句到评论').onclick();
  assert.equal(field.value,'> text\n\ndraft');
 }
});
test('session expiry clears private editor, controls and highlights',async()=>{
 const {context,change,find,highlights}=await article();
 const {document}=context;
 document.currentScript={dataset:{article:'/article'}};
 document.createElementNS=(_,tag)=>document.createElement(tag);
 document.querySelector=()=>document.body;
 context.sessionStorage.removeItem=()=>change(null);
 const responses=[{status:401,ok:false},{ok:true,json:()=>({comments:[],total:0})}];
 await vm.runInNewContext(readFileSync('assets/discussion.js','utf8'),{
  ...context,location:{hash:''},URLSearchParams,fetch:async()=>responses.shift()
 });
 assert.equal(context.sessionStorage.getItem(),null);
 assert.equal(find('dialog'),undefined);
 assert.equal(find('页边批注 · 1'),undefined);
 assert.equal(highlights.size,0);
});
test('pagehide closes private notes and a different restored session cannot reopen them',async()=>{
 const {window,change,find,highlights}=await article();
 window.dispatchEvent(new Event('pagehide'));
 assert.equal(find('dialog'),undefined);
 change('another');
 window.dispatchEvent(Object.assign(new Event('pageshow'),{persisted:true}));
 assert.equal(find('页边批注 · 1'),undefined);
 assert.equal(highlights.size,0);
});
