// Выпадающие списки: кнопка [data-menu="id"] открывает панель .menu с этим id. Открыт всегда не больше чем один.
// Инструменты перерисовываются при каждом пересчёте, поэтому элементы не запоминаем — ищем по id.
let openId = null;
const button = (id) => document.querySelector(`[data-menu="${id}"]`);

/** Открыт ли список сейчас — для тех, кто перерисовывает свою разметку */
export const menuOpen = (id) => openId === id;

function show(id) {
  for (const [key, on] of [[openId, false], [id, true]]) {
    if (!key) continue;
    document.getElementById(key)?.toggleAttribute('hidden', !on);
    button(key)?.setAttribute('aria-expanded', on);
  }
  openId = id;
}
export const closeMenu = () => show(null);

document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-menu]');
  if (b) { show(openId === b.dataset.menu ? null : b.dataset.menu); return; }
  // выбрали действие в списке — он больше не нужен (флажки и ползунок список не закрывают)
  if (openId && e.target.closest('.menu button')) {
    const back = button(openId), byKey = e.detail === 0;
    closeMenu();
    if (byKey) back?.focus(); // с клавиатуры фокус возвращается на кнопку списка
  }
}, true);

document.addEventListener('pointerdown', (e) => { if (openId && !e.target.closest('.menu, [data-menu]')) closeMenu(); }, true);

document.addEventListener('keydown', (e) => {
  if (!openId) return;
  if (e.key === 'Escape') {
    const back = button(openId);
    closeMenu();
    back?.focus();
    e.stopPropagation(); // начатое построение этим Esc не отменяем
  } else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && e.target.closest('button')) {
    const list = [...document.getElementById(openId).querySelectorAll('button:not(:disabled), input')];
    const at = list.indexOf(e.target), n = list.length;
    list[e.key === 'ArrowDown' ? (at + 1) % n : at < 0 ? n - 1 : (at + n - 1) % n]?.focus();
    e.preventDefault();
  }
}, true);
