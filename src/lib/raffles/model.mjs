// Rifas · regras de tela portadas de modules/raffles.js (estado das células, payloads das RPCs).
export const FILTERS = [['active', 'Ativas'], ['mine', 'Minhas Rifas'], ['finished', 'Encerradas'], ['all', 'Todas']];
export const statusLabel = s => (s === 'active' ? 'Aberta' : s === 'finished' ? 'Finalizada' : 'Encerrada');

/** Estado visual da célula (renderNumbersDisplay). */
export function cellState(item, raffle, selected, userId) {
  if (selected.has(item.number)) return 'selected';
  if (raffle.status === 'finished' && raffle.winning_number === item.number) return 'winner';
  if (item.status === 'reserved' && item.user_id && item.user_id === userId) return 'my-reserved';
  return item.status;
}
export const visibleNumbers = (numbers, onlyFree, selected) => (onlyFree ? (numbers || []).filter(n => n.status === 'free' || selected.has(n.number)) : numbers || []);
export const parseManualNumbers = input => String(input || '').split(',').map(s => parseInt(s.trim(), 10)).filter(n => !isNaN(n));

/** Payload de cj7_raffle_create (handleCreateRaffleSubmit). */
export function createPayload(f, imageUrl = null) {
  return {
    title: f.title.trim(), prize: f.prize.trim(), cause: f.cause.trim() || null, description: f.description.trim(),
    pix_key: f.pix_key.trim(), pix_beneficiary_name: f.pix_beneficiary_name.trim(), contact_info: f.contact_info.trim(),
    draw_location: f.draw_location.trim() || 'Ao vivo no Discord', price_per_number: parseFloat(f.price), total_numbers: parseInt(f.total, 10),
    draw_date: f.draw_date ? new Date(f.draw_date).toISOString() : null, image_url: imageUrl,
  };
}
/** Payload de cj7_raffle_update_details. */
export const EDIT_FIELDS = ['title', 'prize', 'cause', 'description', 'pix_key', 'pix_beneficiary_name', 'contact_info', 'draw_location'];
export function editPayload(f) {
  const p = Object.fromEntries(EDIT_FIELDS.map(k => [k, f[k]]));
  p.reason = f.reason || 'Atualização pelo organizador';
  return p;
}
