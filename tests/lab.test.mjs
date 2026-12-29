import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
function setup(){
 const window={};
 vm.runInNewContext(readFileSync('assets/lab.js','utf8'),{window});
 return window.experiment;
}
test('quadratic loss reaches zero at rate 0.5 and diverges above 1',()=>{
 const {steps}=setup();
 assert.equal(steps(.5,3).at(-1),0);
 assert.ok(Math.abs(steps(1.1,2).at(-1))>2);
 assert.equal(steps(.75,2)[1],-1);
});
test('quiz uses published examples for the same decision axis',()=>{
 const {cases}=setup();
 const html=readFileSync('research/tooltune/index.html','utf8');
 for(const [id] of cases) assert(html.includes('glaive-v2:'+id));
 assert.equal(cases.filter(([,q,expected,actual])=>expected===actual).length,2);
});
