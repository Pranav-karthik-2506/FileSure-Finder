// Styled dropdowns. The native <select> stays hidden and holds the value.
export function enhanceSelect(select) {
  const name = select.getAttribute('aria-label');
  const button = Object.assign(document.createElement('button'), { type: 'button', className: 'dd-button' });
  const menu = Object.assign(document.createElement('div'), { className: 'dd-menu', hidden: true });
  button.setAttribute('aria-haspopup', 'listbox');
  menu.setAttribute('role', 'listbox');
  menu.setAttribute('aria-label', name);
  select.hidden = true;
  select.after(button, menu);

  const sync = () => {
    const text = select.selectedOptions[0].text;
    button.textContent = text;
    button.setAttribute('aria-label', `${name}: ${text}`);
  };
  const open = show => {
    menu.hidden = !show;
    button.setAttribute('aria-expanded', show);
  };
  const show = () => {
    menu.replaceChildren(...[...select.options].filter(option => !option.hidden).map(option => {
      const item = Object.assign(document.createElement('button'), { type: 'button', textContent: option.text });
      item.setAttribute('role', 'option');
      item.setAttribute('aria-selected', option.selected);
      item.addEventListener('click', () => {
        select.value = option.value;
        sync();
        open(false);
        button.focus();
        select.dispatchEvent(new Event('change'));
      });
      return item;
    }));
    open(true);
    (menu.querySelector('[aria-selected="true"]') || menu.firstChild).focus();
  };

  button.addEventListener('click', () => menu.hidden ? show() : open(false));
  const wrap = select.parentElement;
  wrap.addEventListener('keydown', event => {
    if (event.key === 'Escape') { open(false); button.focus(); }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    if (menu.hidden) return show();
    const items = [...menu.children];
    const step = event.key === 'ArrowDown' ? 1 : -1;
    items[(items.indexOf(document.activeElement) + step + items.length) % items.length].focus();
  });
  wrap.addEventListener('focusout', event => { if (!wrap.contains(event.relatedTarget)) open(false); });
  document.addEventListener('click', event => { if (!event.composedPath().includes(wrap)) open(false); });
  open(false);
  sync();
  return sync;
}
