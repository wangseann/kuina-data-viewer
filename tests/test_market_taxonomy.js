'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const market = require('../docs/market-taxonomy.js');
const gld = market.describe('stocks','GLD');
assert.equal(gld.category,'Stocks / ETFs');
assert.equal(gld.kind,'Commodity-linked ETP');
assert.match(gld.exposure,/gold/i);
assert.equal(gld.sector,null);
assert.equal(market.describe('stocks','COPX').kind,'Equity ETF');
assert.match(market.describe('stocks','COPX').exposure,/mining compan/i);
assert.equal(market.describe('stocks','GDX').kind,'Equity ETF');
assert.equal(market.describe('stocks','XLE').kind,'Equity ETF');
assert.equal(market.describe('stocks','TLT').kind,'Bond ETF');
for (const symbol of ['EEM','VEA','INDA','FXI']) {
 assert.equal(market.describe('stocks',symbol).kind,'Equity ETF');
 assert.equal(market.groupFor('stocks',symbol),'equities');
}
for (const symbol of ['IEF','BND']) {
 assert.equal(market.describe('stocks',symbol).kind,'Bond ETF');
 assert.equal(market.groupFor('stocks',symbol),'bonds');
}
assert.match(market.describe('stocks','INDA').exposure,/India/);
assert.match(market.describe('stocks','IEF').exposure,/Treasury/);
for (const [symbol,sector] of [['KO','Consumer Staples'],['META','Communication Services'],['UNH','Health Care']]) {
 const item=market.describe('stocks',symbol);
 assert.equal(item.kind,'Company equity');
 assert.equal(item.sector,sector);
 assert.match(item.sectorScheme,/Select Sector SPDR.*27 November 2026/);
 assert.match(item.reference,/holdings-daily-us-en-/);
 assert.equal(market.groupFor('stocks',symbol),'equities');
}
assert.equal(market.describe('stocks','EA').kind,'Company equity');
assert.equal(market.describe('stocks','EA').sector,null);
assert.match(market.detail('stocks','EA'),/Company sector: Unverified/);
for (const symbol of ['MUB','EMB','BKLN','SHY']) assert.equal(market.groupFor('stocks',symbol),'bonds');
for (const symbol of ['EWG','EWJ','EWY','EWT','EWC','EWU']) assert.equal(market.groupFor('stocks',symbol),'equities');
assert.equal(market.describe('stocks','BKLN').kind,'Loan ETF');
assert.match(market.describe('stocks','TIP').exposure,/inflation-linked bonds/i);
assert.equal(market.describe('stocks','AAPL').sector,'Technology');
assert.match(market.describe('stocks','AAPL').sectorScheme,/Nasdaq/);
assert.match(market.describe('stocks','ARI').sectorScheme,/Issuer/);
assert.equal(market.describe('stocks','UNKNOWN-TICKER').kind,'Listed instrument — unclassified');
assert.equal(market.describe('crypto','GLD').kind,'Crypto series');
assert.match(market.describe('commodities','BRENT.CMD/USD').kind,/CFD/);
assert.equal(market.describe('stocks','GLD · Trade').exposure,gld.exposure);
assert.match(market.detail('stocks','USO'),/Commodity-linked ETP/);
assert.match(market.detail('stocks','USO'),/crude oil futures/i);
assert.match(market.detail('stocks','BXSL'),/Exposure: Private corporate loans/);
assert.match(market.detail('stocks','UNKNOWN-TICKER'),/Exposure: Unclassified/);
assert.match(market.snapshotText(3972,4042),/70 newer eligible series/);
assert.match(market.snapshotText(3972,3972),/3,972/);
assert.equal(market.fundRows([['GLD','close','stocks · Funds & ETPs'],['GLD','open','stocks'],['AAPL','close','stocks']]).length,1);
const matrix=JSON.parse(fs.readFileSync(require('node:path').join(__dirname,'../docs/assets/matrix-sector-index-20261130.json'),'utf8'));
assert.equal(market.fundRows(matrix).length,21);
for (const category of ['stocks','crypto','commodities','currencies','derivatives','economics','gdelt','prediction-markets','sentiment','emotions','trade','weather','reddit','other-markets']) assert.ok(market.labels[category]);
for (const file of ['index.html','quality-details.html','explorer.html','matrices.html']) {
 const page=fs.readFileSync(require('node:path').join(__dirname,'../docs',file),'utf8');
 assert.ok(!page.includes('<<<<<<<') && !page.includes('>>>>>>>'),file+' must have no merge markers');
 const scripts=[...page.matchAll(/<script\b[^>]*\bsrc="([^"]+)"/g)].map(match=>match[1]);
 const loadsThroughQualityViewer=scripts.includes('quality-series.js') &&
   fs.readFileSync(require.resolve('../docs/quality-series.js'),'utf8').includes("await import('./market-taxonomy.js')");
 assert.ok(scripts.includes('market-taxonomy.js') || loadsThroughQualityViewer,file+' must load the shared classifier');
}
for (const symbol of ['NEE','DUK','SO','AEP','SRE','EXC','XEL','ED','WEC','D','PEG','ETR','DTE','PPL','AEE','ES']) {
 const item=market.describe('stocks',symbol);
 assert.equal(item.kind,'Company equity',symbol);
 assert.equal(item.sector,'Utilities',symbol);
 assert.match(item.sectorScheme,/Select Sector SPDR.*27 November 2026/);
 assert.match(item.reference,/holdings-daily-us-en-xlu/);
 assert.equal(market.groupFor('stocks',symbol),'equities');
}
for (const symbol of ['EWA','EWH','EWS','EWL','EWZ','EWW','EWP','EWI','EWN','EWD']) {
 assert.equal(market.describe('stocks',symbol).kind,'Equity ETF',symbol);
 assert.equal(market.groupFor('stocks',symbol),'equities');
}
for (const symbol of ['GOVT','AGG','BNDX','IAGG','VCIT','VCSH','JNK','SJNK','USHY','SGOV']) {
 assert.equal(market.describe('stocks',symbol).kind,'Bond ETF',symbol);
 assert.equal(market.groupFor('stocks',symbol),'bonds');
}
for (const symbol of ['DBB','PALL','USCI','UGA']) {
 assert.equal(market.describe('stocks',symbol).kind,'Commodity-linked ETP',symbol);
 assert.equal(market.groupFor('stocks',symbol),'commodities');
}
assert.match(market.describe('stocks','EWA').exposure,/Australia/);
assert.match(market.describe('stocks','BNDX').exposure,/hedged/);
assert.match(market.describe('stocks','UGA').exposure,/gasoline futures/i);
assert.match(market.describe('stocks','PALL').exposure,/palladium/i);
console.log('market taxonomy tests passed');
