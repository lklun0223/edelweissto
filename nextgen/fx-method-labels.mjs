// Payment identity is independent of settlement currency. Only unambiguous generic
// currency-qualified cash aliases are unified; never guess a custom brand alias.
const normalized=label=>String(label??'').normalize('NFKC').trim().toLowerCase().replace(/\s+/g,' ');
const currencies=new Set(Intl.supportedValuesOf('currency').map(code=>code.toLowerCase()));
export const paymentIdentity=label=>{
  const name=normalized(label);
  const qualified=name.match(/^(?:([a-z]{3}) cash|cash ([a-z]{3}))$/);
  return /^(?:cash|歐元現金|港幣現金|現金)$/.test(name)||qualified&&currencies.has(qualified[1]??qualified[2])?'cash':name;
};
export const reservedPoolLabel=label=>/^(?:hkd reserved funds|hkd reserve|reserve hkd|reserved hkd|hkd reserved|預留港幣|港幣預留)$/.test(normalized(label));
export const paymentCurrencyKey=(label,currency)=>paymentIdentity(label)+'|'+currency;
