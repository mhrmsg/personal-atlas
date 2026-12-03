import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

// Exercise the actual preview controller with deterministic DOM events and time.
// Frame identity catches the original offscreen/hidden-tab reload regression.
class Element {
  dataset = {}; events = new Map(); attrs = {}; children = []; style = {}; hidden = false;
  clientWidth = 430; textContent = '';
  addEventListener(name, fn) { this.events.set(name, [...(this.events.get(name) || []), fn]); }
  removeEventListener(name, fn) { this.events.set(name, (this.events.get(name)||[]).filter(f=>f!==fn)); }
  dispatch(name, detail = {}) { for(const fn of [...(this.events.get(name)||[])]) fn(detail); }
  setAttribute(k,v) { this.attrs[k] = v; }
  removeAttribute(k) { delete this.attrs[k]; }
  append(child) { this.children.push(child); child.parent = this; }
  remove() { this.parent.children = this.parent.children.filter(c=>c!==this); }
}
const selectors = ['.preview-viewport','.preview-message','.preview-detail','.preview-status','.preview-load','.preview-retry'];
const root = new Element(); root.dataset = { previewUrl:'https://example.test/', previewTitle:'Example' };
const children = Object.fromEntries(selectors.map(s=>[s,new Element()]));
root.querySelector = s=>children[s];
const doc = new Element(); doc.readyState='complete'; doc.hidden=false;
doc.querySelectorAll = s=>s==='[data-preview-url]'?[root]:[];
let creations = 0;
doc.createElement = tag=>{ assert.equal(tag,'iframe'); creations++; return new Element(); };
const win = new Element();
let now=0, next=0; const timers = new Map();
const setTimer = (fn,delay=0)=>{ const id=++next; timers.set(id,{at:now+delay,fn});return id; };
const clearTimer = id=>timers.delete(id);
function advance(ms) { const end=now+ms; for(;;) { const due=[...timers].filter(([,t])=>t.at<=end).sort((a,b)=>a[1].at-b[1].at)[0]; if(!due)break; now=due[1].at;timers.delete(due[0]);due[1].fn(); } now=end; }
const observers=[];
class Observer { constructor(fn){this.fn=fn;observers.push(this);} observe(){} disconnect(){} }
win.IntersectionObserver=Observer;
win.ResizeObserver=Observer;
win.setTimeout=setTimer;
let source=ts.transpileModule(fs.readFileSync(new URL('../projects/projects.ts',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
source=source.replace(/import[^;]+;/,'').replaceAll('import.meta.hot','false');
vm.runInNewContext(source,{window:win,document:doc,location:{search:'',protocol:'https:'},navigator:{},URLSearchParams,IntersectionObserver:Observer,ResizeObserver:Observer,requestAnimationFrame:fn=>setTimer(fn),clearTimeout:clearTimer,previewBlockReason:()=>null});
const frame=()=>children['.preview-viewport'].children[0];
const visible = flag=>observers[0].fn([{target:root,isIntersecting:flag}]);
assert.equal(creations,0);
visible(true); advance(500); assert.equal(creations,1);
const first=frame(); first.dispatch('load');
visible(false); advance(30000); assert.equal(frame(),first,'Offscreen frame must remain after 30 seconds');
doc.hidden=true; doc.dispatch('visibilitychange');advance(30000); assert.equal(frame(),first,'Hidden tab must retain its document');
doc.hidden=false;doc.dispatch('visibilitychange');visible(true);advance(500);assert.equal(creations,1,'Returning to a card must not reload');
win.dispatch('pagehide',{persisted:true});win.dispatch('pageshow',{persisted:true});advance(500);assert.equal(frame(),first,'BFCache restoration must retain the frame');
children['.preview-load'].dispatch('click');assert.equal(creations,2);assert.notEqual(frame(),first,'Manual refresh must replace the frame');
const refreshed=frame();refreshed.dispatch('load');visible(false);visible(true);advance(500);assert.equal(frame(),refreshed);
win.dispatch('pagehide',{persisted:false});assert.equal(frame(),undefined,'Actual page disposal frees resources');
console.log('PASS: lazy first load, 30s offscreen retention, hidden-tab retention, BFCache retention, explicit refresh and page cleanup');
