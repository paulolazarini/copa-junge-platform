// Shared presentational content; each caller retains its own sort/expand state.
import {renderIconHTML} from './icons.js';

const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const controlChevron=()=>renderIconHTML('chevron-down', {className: 'cj-control-icon'});
export const sortControlContent=(label,subtitle='')=>`<span class="cj-control-label">${escape(label)}${subtitle?`<small>${escape(subtitle)}</small>`:''}</span>${controlChevron()}`;
