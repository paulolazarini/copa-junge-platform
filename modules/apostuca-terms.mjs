// Legacy v3 quantity mapping, retained for compatibility. Quantities represent
// fictitious points only; no real-world obligations. No silent rounding.
export const APOSTUCA_TERMS_VERSION = 'pastries-no-deposit-v3';
export const APOSTUCA_VOID_POLICY='draw-cancel-or-inconclusive-no-obligation-v1';
export const APOSTUCA_VOID_POLICY_TEXT='Empate do confronto (incluindo MD2 em 1–1) ou partida cancelada: sem vencedor e sem pontuação definida para nenhum dos lados. Na proposta livre, critério inconclusivo também não define vencedor nem pontuação.';
export function pastryTerms(base, odds) {
  base=String(base).trim(); odds=String(odds).trim().replace(',', '.');
  if (!/^[0-9]{1,7}$/.test(base) || !/^[0-9]{1,7}(\.[0-9]{1,6})?$/.test(odds)) throw new Error('Informe quantidade inteira e odd decimal válida.');
  const [whole, fraction='']=odds.split('.');
  const scale=10n**BigInt(fraction.length), units=BigInt(whole+fraction), amount=BigInt(base);
  const product=amount*units;
  if (amount<=0n || units<=0n || amount>1000000n || units>1000000n*scale || product>1000000n*scale || product%scale!==0n) throw new Error('Use quantidades finais inteiras, sem arredondamento.');
  return {base:amount.toString(),odds,creator_due:(product/scale).toString()};
}
export const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function safeAvatar(value) { try {const u=new URL(value);return u.protocol==='https:' && !u.username && !u.password && u.hostname.endsWith('.steamstatic.com') ? u.href : '';}catch{return '';}}

export const APOSTUCA_OPEN_VERSION='pastries-open-odds-v4';
export function openOddsTerms(odds,multiplierSide,base=null) {
  odds=String(odds).trim().replace(',', '.');
  if(!/^[0-9]{1,7}(\.[0-9]{1,6})?$/.test(odds))throw new Error('Informe uma odd decimal válida.');
  const [whole,fraction='']=odds.split('.'),scale=10n**BigInt(fraction.length),units=BigInt(whole+fraction);
  if(units<=0n||units>1000000n*scale)throw new Error('Informe uma odd positiva de até 1.000.000.');

  if(!['creator','taker'].includes(multiplierSide))throw new Error('Escolha quem recebe o multiplicador.');
  if(base===null)return {contract_version:APOSTUCA_OPEN_VERSION,odds,multiplier_side:multiplierSide,base:null,taker_due:null,creator_due:null};
  const terms=pastryTerms(base,odds);
  return {...terms,contract_version:APOSTUCA_OPEN_VERSION,multiplier_side:multiplierSide,taker_due:multiplierSide==='creator'?terms.creator_due:terms.base,creator_due:multiplierSide==='taker'?terms.creator_due:terms.base};
}

export const APOSTUCA_FIXED_VERSION='pastries-fixed-quantities-v5';
export function fixedQuantityTerms(creatorReceives,creatorDelivers) {
  const values=[creatorReceives,creatorDelivers].map(value=>String(value??'').trim());
  if(values.some(value=>!/^\d{1,7}$/.test(value)||BigInt(value)<1n||BigInt(value)>1000000n))throw new Error('Informe as duas quantidades inteiras, de 1 a 1.000.000, sem arredondamento.');
  const [taker_quantity,creator_quantity]=values.map(value=>BigInt(value).toString());
  return {contract_version:APOSTUCA_FIXED_VERSION,base:null,odds:null,multiplier_side:null,taker_quantity,creator_quantity,taker_due:taker_quantity,creator_due:creator_quantity};
}

// Both initial UI paths use the existing offer command. A quantity-only proposal
// derives its preview from immutable original terms; its payload omits overrides.
export function initialOfferTerms(original,values,mode='counter') {
  if(mode==='proposal')return openOddsTerms(original.odds,original.multiplier_side,values.base);
  if(mode!=='counter')throw new Error('Escolha fazer proposta ou contraproposta.');
  return openOddsTerms(values.odds,values.multiplier_side,values.base);
}
