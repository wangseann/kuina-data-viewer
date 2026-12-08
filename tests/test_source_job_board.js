const fs=require('fs'),vm=require('vm'),assert=require('assert');
function element(){return {children:[],listeners:{},value:'',textContent:'',append(...xs){this.children.push(...xs)},replaceChildren(...xs){this.children=xs},addEventListener(k,fn){this.listeners[k]=fn}};}
const snapshot=JSON.parse(fs.readFileSync(process.argv[3],'utf8'));
const elements={};
for(const key of ['source-jobs-data','source-job-person','source-job-list','source-job-note','source-job-refresh'])elements[key]=element();
elements['source-jobs-data'].textContent=JSON.stringify(snapshot);
let copied='',response=snapshot;
const cells=['open','same-provider','reserved','unregistered'].map((id,i)=>Object.assign(element(),{dataset:{sourceId:id,provider:i<2?snapshot.jobs[0].provider:i===2?'reserved':'Unregistered'}}));
const document={querySelectorAll:()=>cells,getElementById:k=>elements[k],createElement:()=>element()};
vm.runInNewContext(fs.readFileSync(process.argv[2],'utf8'),{document,URLSearchParams,console,navigator:{clipboard:{writeText:async v=>{copied=v}}},fetch:async()=>({ok:true,text:async()=>JSON.stringify(response)})});
const cards=()=>elements['source-job-list'].children;
const link=(i)=>cards()[i].children.find(x=>x.textContent==='Claim via GitHub'||x.textContent==='Choose your name to claim');
assert.equal(cards().length,3);
assert.equal(link(0).href,'#source-job-person');
assert.equal(cells[2].children[0].textContent,'In progress · Seann');
assert.equal(cells[3].textContent,'Awaiting provider registration');
elements['source-job-person'].value='linh';elements['source-job-person'].listeners.change();
const url=new URL(link(0).href);
assert.equal(url.hostname,'github.com');
assert.equal(url.searchParams.get('title'),'[Kuina claim] '+snapshot.jobs[0].id);
for(const cell of cells.slice(0,2)) assert.equal(cell.children[1].children[0].href,url.href,'Shared provider uses one claim ID for both rows');
assert.equal(cells[2].children[1].children[0].href,'https://github.com/wangseann/kuina-data-viewer/issues/42');
const request=JSON.parse(url.searchParams.get('body').split('\n')[1]);
assert.equal(request.person,'linh');assert.equal(request.action,'assign');
assert.equal(snapshot.jobs[0].state,'open','Opening the form must not claim work optimistically');
async function test(){
  await cards()[1].children.find(x=>x.textContent==='Copy agent instructions').listeners.click();
  assert(copied.includes('prepare-work'));assert(copied.includes('--person seann'));assert(copied.includes('--assignment-issue 42'));
  response=JSON.parse(JSON.stringify(snapshot));response.jobs[1].stage='active';
  await elements['source-job-refresh'].listeners.click();
  await cards()[1].children.find(x=>x.textContent==='Copy agent instructions').listeners.click();
  assert(!copied.includes('prepare-work'),'An existing worker must not prepare another claim');
  assert(copied.includes('--status completed'));
  assert(copied.includes('Do not wait for coordinator admission or plan-verification receipts'),
    'Claimed source owners must receive the self-service policy, not a second approval handoff');
  assert(copied.includes('coordination/SOURCE_JOBS.md'), 'Copy the authoritative current source policy');
  assert(copied.includes('bounded provisional qualification'), 'Explain how to check content when metadata is insufficient');
  assert(!copied.includes('source admission must pass'), 'Do not restore the retired manual handoff');
  await cards()[2].children.find(x=>x.textContent==='Copy agent instructions').listeners.click();
  assert(!copied.includes('prepare-work'));assert(copied.includes('already reported finished'));
  response={schema:'bad'};
  await elements['source-job-refresh'].listeners.click();
  assert.equal(cards().length,3,'Invalid refresh must retain reservations');
  assert(elements['source-job-note'].textContent.includes('retained'));
}
test().catch(e=>{console.error(e);process.exitCode=1});
