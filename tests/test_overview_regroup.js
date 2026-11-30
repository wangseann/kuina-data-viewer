'use strict';
const assert=require('node:assert/strict');
const {webcrypto}=require('node:crypto');
if (!globalThis.crypto) Object.defineProperty(globalThis,'crypto',{value:webcrypto});
const quality=require('../docs/quality-series.js');
class Element {
  constructor(tag='div') {this.tag=tag;this.children=[];this.dataset={};this.attributes={};this.className='';this.parentElement=null;}
  append(...items) {
    for (const item of items) {
      if (item.tag==='#fragment') {this.append(...[...item.children]);continue;}
      if (item.parentElement) item.parentElement.children.splice(item.parentElement.children.indexOf(item),1);
      item.parentElement=this;this.children.push(item);
    }
  }
  replaceChildren(...items) {for(const c of this.children)c.parentElement=null;this.children=[];this.append(...items);}
  querySelectorAll(selector) {
    const name=selector.slice(1),found=[];
    for (const child of this.children) {
      if (child.className.split(' ').includes(name))found.push(child);
      found.push(...child.querySelectorAll(selector));
    }
    return found;
  }
  setAttribute(key,value) {this.attributes[key]=value;}
}
(async()=>{
 const types=['stocks','crypto','commodities','currencies','derivatives','economics','gdelt','prediction-markets','sentiment','emotions','trade','weather','reddit','other-markets'];
 const summary={schema:4,audit_utc:'2026-11-09T14:39:02+00:00',assessment_utc:'2026-11-10T01:00:00+00:00',types:types.map(id=>({id,confirmed_series:0,excluded_series:0,failure_masks:[]}))};
 summary.types[0]={...summary.types[0],confirmed_series:1,excluded_series:1,failure_masks:[{mask:3,count:1}]};
 const good={id:'a'.repeat(64),label:'GLD',variable:'close',source:'Alpaca',native_seconds:900,mask:0};
 const bad={...good,id:'b'.repeat(64),label:'TLT',mask:3};
 const sha=require('node:crypto').createHash('sha256').update(quality.canonicalJSON(summary)).digest('hex');
 const index={schema:1,audit_utc:summary.audit_utc,assessment_utc:summary.assessment_utc,counts_sha256:sha,catalogue_sha256:'c'.repeat(64),types:types.map(id=>({id,series:id==='stocks'?[good,bad]:[]}))};
 const root=new Element('section');root.dataset.marketView='audit';
 const status=new Element('p');status.dataset={countsSha256:sha,auditUtc:index.audit_utc,assessmentUtc:index.assessment_utc};root.append(status);
 const originals=[];const tiles=[];
 for (const [i,state] of ['eligible','excluded'].entries()) {
  const grid=new Element();grid.className='series-grid';grid.dataset={seriesType:'stocks',seriesState:state};
  const tile=new Element('span');tile.className='square';tile.dataset=i?{failureMask:'3'}:{};tile.attributes.style=i?'original multicolour failure':'original green';
  grid.append(tile);root.append(grid);originals.push(grid);tiles.push(tile);
 }
 const document={title:'Kuina · Data overview',getElementById:id=>id==='series-names-status'?status:null,createElement:tag=>new Element(tag),createDocumentFragment:()=>new Element('#fragment'),querySelectorAll:selector=>root.querySelectorAll(selector)};
 assert.equal(await quality.apply(document,index,summary),2);
 assert.equal(root.dataset.marketView,'exposure');
 const groups=root.querySelectorAll('.series-grid');
 assert.deepEqual(groups.map(g=>g.dataset.seriesMarket),['commodities','bonds']);
 assert.deepEqual(root.querySelectorAll('.square'),tiles,'actual existing nodes are moved once');
 assert.ok(originals.every(g=>g.children.length===0));
 assert.equal(tiles[1].attributes.style,'original multicolour failure');
 assert.equal(tiles[1].dataset.failureMask,'3');
 assert.ok(status.parentElement===root);
 assert.equal(await quality.apply(document,index,summary),2,'projected view can be validated again');
 assert.equal(root.querySelectorAll('.square').length,2);
 console.log('overview DOM node movement tests passed');
})().catch(e=>{console.error(e);process.exitCode=1;});
