// «Баг / идея»: адрес новой задачи в GitHub Issues с заполненными заголовком и текстом
import { tx, lang } from '../i18n.js';

/** Адрес сайта на языке страницы */
export const HOST = `https://math.flew96.com/${lang === 'ru' ? '' : `${lang}/`}`;
export const SITE = `${HOST}stereo/`;
export const ISSUES = 'https://github.com/flew96/math/issues/new';
const MAX_LINK = 6000; // адрес страницы GitHub не может быть бесконечным

/** Ссылка на задачу для сообщения: с локального сервера она бесполезна, поэтому ведёт на сайт */
export function publicLink(origin, pathname, code) {
  const local = /^https?:\/\/(localhost|127\.|\[::1\])/.test(origin);
  return `${local ? SITE : origin + pathname}#s=${code}`;
}

/** { bug, summary, details, figure, items, conds, link? } → адрес страницы новой задачи */
export function issueUrl({ bug, summary, details, figure, items, conds, link }) {
  const title = `${bug ? tx`[Баг]` : tx`[Идея]`} ${summary}`;
  let body = details || (bug ? tx`_Опишите, что делали, что ожидали и что получилось._` : tx`_Опишите идею._`);
  body += tx`\n\n---\nФигура: ${figure}; построений: ${items}; условий: ${conds}.`;
  if (link !== undefined) {
    body += link.length < MAX_LINK ? tx`\n[Открыть задачу](${link})` : tx`\n_Ссылка на задачу слишком длинная — приложите файл (кнопка «Сохранить»)._`;
  }
  return `${ISSUES}?${new URLSearchParams({ title, body, labels: bug ? 'bug' : 'enhancement' })}`;
}
