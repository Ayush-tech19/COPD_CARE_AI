// Adds theme classes & mobile menu button to all pages that have a sidebar
document.addEventListener('DOMContentLoaded', () => {
  const navItem = document.querySelector('.sidebar-item');
  const side = navItem ? navItem.closest('aside, .fixed, .sidebar') : null;
  if (!side) return;

  const shell = side.parentElement;
  const main = side.nextElementSibling || document.querySelector('.ml-64');
  if (!shell || !main) return;

  document.body.classList.add('app-page');
  shell.classList.add('app-shell');
  side.classList.add('app-side');
  main.classList.add('app-main');

  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'menu-btn';
  const backdrop = document.createElement('div');
  backdrop.className = 'menu-backdrop';

  const setOpen = (open) => {
    document.body.classList.toggle('nav-open', open);
    button.textContent = open ? '✕' : '☰';
    button.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    button.setAttribute('aria-expanded', String(open));
  };

  button.addEventListener('click', () => setOpen(!document.body.classList.contains('nav-open')));
  backdrop.addEventListener('click', () => setOpen(false));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') setOpen(false); });
  side.addEventListener('click', (e) => { if (e.target.closest('a')) setOpen(false); });

  setOpen(false);
  document.body.append(button, backdrop);
});