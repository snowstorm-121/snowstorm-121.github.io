import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

function setup() {
  let token = null;
  const calls = [];
  const window = {};
  vm.runInNewContext(readFileSync("assets/space.js", "utf8"), {
    window, document: {currentScript:{dataset:{}}}, sessionStorage:{getItem:()=>token},
    AbortSignal, fetch:async (url,options) => { calls.push({url,...options});return new Response(null,{status:204}); }
  });
  return {space:window.readerSpace,calls,login:()=>token="reader"};
}
test("cloud actions need a session, never send credentials to redirects or in payloads",async()=>{
  const {space,calls,login}=setup();
  await assert.rejects(space.request({read:2}));
  assert.equal(calls.length,0);
  login();
  await space.request({read:2});
  assert.equal(calls[0].redirect,"error");
  assert.equal(calls[0].headers.Authorization,"Bearer reader");
  assert.equal(calls[0].body,'{"read":2}');
});
test("article progress resumes from the same relative position across screen heights",()=>{
  const {space}=setup();
  assert.equal(space.progress(100,1100,600),0);
  assert.equal(space.progress(-500,1100,600),100);
  assert.equal(space.progress(-250,1100,600),50);
  assert.equal(space.progress(-200,300,600),100);
});
