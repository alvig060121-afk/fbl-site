/* Contact bar: WhatsApp, Telegram and (on phones) the request button stay on screen on every page.
   The chat opens with a ready first line naming the page, so the manager sees what the visitor read.
   It steps aside while the request block, which has the same contacts, is on screen. */
import { $ } from '../core/dom.js';
import { pick } from '../core/i18n.js';
import { config } from '../config.js';

const TEXT = pick({
  ru: { label: 'Быстрая связь', request: 'Заявка', hello: page => `Здравствуйте! Пишу с сайта FBL Group, страница «${page}».` },
  en: { label: 'Quick contact', request: 'Request', hello: page => `Hello! I am writing from the FBL Group website, page “${page}”.` },
});

const icon = id => `<svg aria-hidden="true"><use href="#${id}"/></svg>`;

export function initContactBar() {
  const page = ($('h1')?.textContent ?? document.title).replace(/\s+/g, ' ').trim();
  const text = encodeURIComponent(TEXT.hello(page));
  const request = $('#request');
  const bar = document.createElement('nav');
  bar.className = 'cbar';
  bar.setAttribute('aria-label', TEXT.label);
  bar.innerHTML = `<a href="https://wa.me/${config.contacts.whatsapp}?text=${text}" target="_blank" rel="noopener">${icon('i-wa')}WhatsApp</a>`
    + `<a href="${config.contacts.telegram}?text=${text}" target="_blank" rel="noopener">${icon('i-tg')}Telegram</a>`
    + (request ? `<a class="cbar__req" href="#request">${TEXT.request}</a>` : '');
  document.body.appendChild(bar);
  if (!request) return;
  new IntersectionObserver(([entry]) => bar.classList.toggle('is-off', entry.isIntersecting)).observe(request);
}
