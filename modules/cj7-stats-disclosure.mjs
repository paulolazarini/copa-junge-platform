// Keep the expanded content visible after activating a control in the last table column.
export function setStatsPlayerExpanded(button, detail, expanded) {
  if (!button || !detail) return;
  detail.hidden=!expanded;
  button.setAttribute('aria-expanded',String(expanded));
  button.setAttribute('aria-label',`${expanded?'Recolher':'Mostrar'} detalhes de ${button.dataset.playerName}`);
  if (expanded) {
    const scroller=detail.closest('.stats-scroll');
    if(scroller)scroller.scrollLeft=0;
    const title=detail.querySelector('[data-detail-title]');
    title?.focus({preventScroll:true});
    title?.scrollIntoView({block:'start',inline:'nearest',behavior:'instant'});
  } else {
    button.focus({preventScroll:true});
    button.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});
  }
}
