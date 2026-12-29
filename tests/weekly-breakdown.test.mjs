import test from 'node:test';
import assert from 'node:assert/strict';
import {emptyLedger,prepareBatch} from '../nextgen/ledger.mjs';
import {weeklyFormula} from '../nextgen/weekly-settlement.mjs';

test('weekly expense is the sum of general and special expenses, not an additional deduction',async()=>{
  const {next}=await prepareBatch(emptyLedger(),JSON.stringify({
    protocol:'workie-transfer',version:1,batch_id:crypto.randomUUID(),
    operations:[{op:'ADD',entity:'expense',data:{
      description:'Synthetic trip expense',type:'SPECIAL',amount:1900,currency:'HKD',date:'2026-12-27'
    }}]
  }));
  const report=weeklyFormula(next,'2026-12-27','2026-12-29',{opening:238300,income:110000,observed:4600});
  assert.equal(report.expense,343700);
  assert.equal(report.special,190000);
  assert.equal(report.general,153700);
  assert.equal(report.general+report.special,report.expense);
  assert.equal(report.closing,4600);
});
