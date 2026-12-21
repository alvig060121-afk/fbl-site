/* Article contents: open beside the text on wide screens, folded on narrow ones; marks the section being read. */
import { $, $$ } from '../core/dom.js';

const WIDE = '(min-width: 1101px)';

export function initToc() {
  const toc = $('[data-toc]');
  if (!toc) return;
  const wide = matchMedia(WIDE);
  const fold = () => { toc.open = wide.matches; };
  fold();
  wide.addEventListener('change', fold);
  // On wide screens the list is a side column, not a fold-out.
  $('summary', toc).addEventListener('click', event => { if (wide.matches) event.preventDefault(); });

  const links = new Map($$('a', toc).map(link => [link.hash.slice(1), link]));
  const mark = id => links.forEach((link, key) => {
    if (key === id) link.setAttribute('aria-current', 'true');
    else link.removeAttribute('aria-current');
  });
  const observer = new IntersectionObserver(entries => {
    const seen = entries.find(entry => entry.isIntersecting);
    if (seen) mark(seen.target.id);
  }, { rootMargin: '-15% 0px -70% 0px' });
  links.forEach((_, id) => { const target = document.getElementById(id); if (target) observer.observe(target); });
}
