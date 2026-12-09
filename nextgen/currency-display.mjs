import {displayQuote} from './rates.mjs';
import {paymentValue} from './ledger.mjs';
export const displayMode=ledger=>ledger?.settings.money_display==='HKD'?'HKD':'ORIGINAL';
export function displayMoney(ledger,cents,currency='HKD',options={}){
 const native={cents,currency,approx:false,missing:false};
 if(cents==null||currency==='HKD'||displayMode(ledger)==='ORIGINAL')return native;
 const rate=options.hkd===undefined?displayQuote(ledger,currency)?.rate:null;
 const hkd=options.hkd===undefined?(rate?Math.round(cents*rate):null):options.hkd;
 if(hkd==null)return {...native,missing:true};
 return {cents:hkd,currency:'HKD',approx:options.approx??true,missing:false};
}
export function displayPayment(ledger,row){
 const d=row.data,sign=d.kind==='REFUND'?-1:1;
 return displayMoney(ledger,Math.round(d.amount*100)*sign,d.currency,{hkd:paymentValue(ledger,row)==null?null:paymentValue(ledger,row)*sign,approx:d.settlement_hkd==null});
}
