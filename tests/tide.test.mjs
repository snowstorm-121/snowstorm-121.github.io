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
