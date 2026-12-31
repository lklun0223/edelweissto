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

test('4 / 8 / 12 / all weekly ranges use distinct calendar axes, including missing and ongoing weeks',async()=>{
  const {weeklyRangeDates}=await import('../nextgen/weekly-settlement.mjs');
  const asOf='2027-01-03',selected='2026-12-27';
  const history=['2026-09-20','2026-10-25','2026-12-27'];
  for(const n of [4,8,12]){
    const dates=weeklyRangeDates(String(n),selected,asOf,history);
    assert.equal(dates.length,n);
    assert.equal(dates.at(-1),asOf);
    assert.ok(dates.includes(selected));
  }
  assert.deepEqual(weeklyRangeDates('4',selected,asOf,history),['2026-12-13','2026-12-20','2026-12-27','2027-01-03']);
  assert.equal(weeklyRangeDates('all',selected,asOf,history).length,16);
  assert.equal(weeklyRangeDates('all',selected,asOf,history)[0],'2026-09-20');
  // A historic selection moves the window instead of silently enlarging it.
  assert.deepEqual(weeklyRangeDates('4','2026-10-25',asOf,history),['2026-10-04','2026-10-11','2026-10-18','2026-10-25']);
  assert.deepEqual(weeklyRangeDates('all',selected,asOf,[]),['2026-12-27','2027-01-03']);
});
