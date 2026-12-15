// Adds the mobile menu button to pages that have a sidebar
document.addEventListener('DOMContentLoaded', () => {
  const main = document.querySelector('.flex.h-screen > .ml-64');
  if (!main) return;
  const shell = main.parentElement;
  const side = shell.firstElementChild;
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
