/** Runs the class selection quiz (`/class-selection/`). */
import {
  describe,
  pickMatches,
  questionsFor,
  rankSpecs,
  specsFor,
  type QuizMode,
  type QuizQuestion,
  type QuizResult,
  type QuizRole,
} from '../lib/classQuiz';
import type { QuizCard, QuizData } from '../lib/classSelection';
import { LayerVideo } from '../lib/showcase/video';

type View = 'start' | 'ask' | 'review' | 'results';
interface State {
  view: View;
  role: QuizRole;
  mode: QuizMode;
  /** Question ids in the order they are asked, shuffled for every quiz. */
  order: string[];
  /** Index of the question on screen. */
  index: number;
  /** Chosen answer per question id. */
  picks: Record<string, number>;
}

const STORAGE_KEY = 'class-quiz';
const LETTERS = 'ABCDEFGH';
/** Long enough to see which answer was picked. */
const ADVANCE_MS = 260;

const root = document.querySelector<HTMLElement>('[data-quiz]')!;
const data: QuizData = JSON.parse(document.querySelector('[data-quiz-data]')!.textContent!);
const $ = <T extends HTMLElement = HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

const firstRole = Object.keys(data.quizzes)[0] as QuizRole;
let state: State = load() ?? { view: 'start', role: firstRole, mode: 'short', order: [], index: 0, picks: {} };
let advancing: number | undefined;
let clip: LayerVideo | undefined;

/** The questions of the current quiz, in the order they are asked. */
const asked = () => inOrder(questionsFor(data.quizzes[state.role]!, state.mode), state.order);

function inOrder(questions: QuizQuestion[], order: string[]): QuizQuestion[] {
  return order.map((id) => questions.find((q) => q.id === id)!);
}

/** Question ids of a quiz in random order. Questions in `first` were already asked and stay in front. */
function shuffled(role: QuizRole, mode: QuizMode, first: string[] = []): string[] {
  const rest = questionsFor(data.quizzes[role]!, mode).map((q) => q.id).filter((id) => !first.includes(id));
  for (let i = rest.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [rest[i], rest[j]] = [rest[j], rest[i]];
  }
  return [...first, ...rest];
}

/** Restores a quiz that was left or reloaded in this tab. Null when it no longer fits the questions. */
function load(): State | null {
  try {
    const saved: State = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? 'null');
    const quiz = saved && data.quizzes[saved.role];
    if (!quiz || !['short', 'deep'].includes(saved.mode)) return null;
    if (saved.view === 'start') return { ...saved, order: [], index: 0, picks: {} };
    const current = questionsFor(quiz, saved.mode);
    const sameQuestions = saved.order.length === current.length && current.every((q) => saved.order.includes(q.id));
    if (!sameQuestions) return null;
    const questions = inOrder(current, saved.order);
    const picks = Object.fromEntries(questions.filter((q) => q.answers[saved.picks[q.id]]).map((q) => [q.id, saved.picks[q.id]]));
    const firstOpen = questions.findIndex((q) => picks[q.id] === undefined);
    if ((saved.view === 'results' || saved.view === 'review') && firstOpen >= 0) return { ...saved, picks, view: 'ask', index: firstOpen };
    const limit = firstOpen < 0 ? questions.length - 1 : firstOpen;
    return { ...saved, picks, index: Math.max(0, Math.min(Number(saved.index) || 0, limit)) };
  } catch {
    return null;
  }
}

function save() {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Storage is blocked: the quiz still works, it just isn't restored.
  }
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

/** Applies a change and draws the result. Focus moves to the new heading, so screen readers announce it. */
function go(change: Partial<State>) {
  window.clearTimeout(advancing);
  advancing = undefined;
  state = { ...state, ...change };
  save();
  render();
  const heading = root.querySelector<HTMLElement>(`[data-view="${state.view}"] h1`)!;
  heading.focus({ preventScroll: true });
  window.scrollTo({ top: 0 });
}

function render() {
  for (const view of root.querySelectorAll<HTMLElement>('[data-view]')) view.hidden = view.dataset.view !== state.view;
  clip?.dispose();
  clip = undefined;
  if (state.view === 'start') renderStart();
  else if (state.view === 'ask') renderQuestion();
  else if (state.view === 'review') renderReview();
  else renderResults();
}

function renderStart() {
  for (const button of root.querySelectorAll<HTMLButtonElement>('[data-role]')) {
    button.setAttribute('aria-pressed', String(button.dataset.role === state.role));
  }
  for (const count of root.querySelectorAll<HTMLElement>('[data-count]')) {
    count.textContent = String(questionsFor(data.quizzes[state.role]!, count.dataset.count as QuizMode).length);
  }
}

function answerButton(text: string, index: number, pressed: boolean) {
  const button = el('button', 'cq-answer');
  button.type = 'button';
  button.setAttribute('aria-pressed', String(pressed));
  button.style.setProperty('--i', String(index));
  const letter = el('span', 'cq-letter', LETTERS[index]);
  letter.setAttribute('aria-hidden', 'true');
  button.append(letter, el('span', '', text));
  return button;
}

function renderQuestion() {
  const questions = asked();
  const question = questions[state.index];
  const picked = state.picks[question.id];
  $('[data-prompt]').textContent = question.prompt;
  $('[data-number]').textContent = `${state.index + 1} of ${questions.length}`;
  $('[data-progress]').style.width = `${(100 * state.index) / questions.length}%`;
  updateActions();
  $('[data-answers]').replaceChildren(
    ...question.answers.map((answer, i) => {
      const button = answerButton(answer.text, i, i === picked);
      button.addEventListener('click', () => pick(i));
      return button;
    }),
  );
  // Restarts the entrance animation.
  const wrap = $('[data-question]');
  wrap.classList.remove('is-in');
  void wrap.offsetWidth;
  wrap.classList.add('is-in');
}

/** Shows what the player can do next. The last question waits for them, so they can review first. */
function updateActions() {
  const questions = asked();
  const answered = state.picks[questions[state.index].id] !== undefined;
  const last = state.index === questions.length - 1;
  $('[data-next]').hidden = !answered || last;
  $('[data-finish]').hidden = !answered || !last;
  $('.cq-ask-actions [data-review]').hidden = Object.keys(state.picks).length === 0;
}

function renderReview() {
  const questions = asked();
  const list = $('[data-review-list]');
  list.replaceChildren(
    ...questions.flatMap((question, i) => {
      if (state.picks[question.id] === undefined) return [];
      const item = el('li');
      item.value = i + 1;
      const row = el('details', 'cq-review-row');
      // Opening one row closes the others.
      row.name = 'class-quiz-review';
      const summary = el('summary');
      const text = el('span');
      const chosen = el('span', 'cq-review-answer', question.answers[state.picks[question.id]].text);
      text.append(el('b', '', question.prompt), chosen);
      summary.append(el('span', 'cq-review-number', String(i + 1)), text, el('span', 'cq-review-change', 'Change'));
      const answers = el('div', 'cq-answers');
      answers.append(
        ...question.answers.map((answer, j) => {
          const button = answerButton(answer.text, j, j === state.picks[question.id]);
          button.addEventListener('click', () => {
            state.picks = { ...state.picks, [question.id]: j };
            save();
            chosen.textContent = answer.text;
            answers.querySelectorAll('button').forEach((other, k) => other.setAttribute('aria-pressed', String(k === j)));
            row.open = false;
            summary.focus();
          });
          return button;
        }),
      );
      row.append(summary, answers);
      item.append(row);
      return [item];
    }),
  );
  const open = questions.findIndex((q) => state.picks[q.id] === undefined);
  $('[data-leave-review]').textContent = open < 0 ? 'See my results' : `Continue with question ${open + 1}`;
}

function leaveReview() {
  const open = asked().findIndex((q) => state.picks[q.id] === undefined);
  go(open < 0 ? { view: 'results' } : { view: 'ask', index: open });
}

function pick(answer: number) {
  // One answer per question, also on a double click.
  if (advancing !== undefined) return;
  state.picks = { ...state.picks, [asked()[state.index].id]: answer };
  save();
  $('[data-answers]').querySelectorAll('button').forEach((button, i) => button.setAttribute('aria-pressed', String(i === answer)));
  updateActions();
  if (state.index < asked().length - 1) advancing = window.setTimeout(next, ADVANCE_MS);
}

function next() {
  go({ index: state.index + 1 });
}

function icon(card: QuizCard) {
  const image = el('img', 'cq-spec-icon');
  image.alt = '';
  image.src = card.icon ?? card.emblem;
  return image;
}

function guideLink(card: QuizCard, className: string) {
  const link = el('a', className, card.link.label);
  link.href = card.link.href;
  if (card.link.external) {
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
  }
  link.setAttribute('aria-label', `${card.link.label}: ${card.label} ${card.title}`);
  return link;
}

function heading(card: QuizCard, tag: string) {
  const head = el('div', 'cq-card-head');
  const names = el('div');
  names.append(el('p', 'cq-tag', tag), el('h3', 'cq-class', card.title));
  const spec = el('p', 'cq-spec');
  spec.append(icon(card), card.label);
  names.append(spec);
  head.append(names);
  return head;
}

function art(card: QuizCard) {
  const layer = el('div', 'cq-art');
  layer.setAttribute('aria-hidden', 'true');
  if (card.art) {
    const image = el('img', 'cq-cutout');
    image.alt = '';
    image.src = card.art;
    image.style.objectPosition = card.focus;
    layer.append(image);
  }
  return layer;
}

function reasons(result: QuizResult, count: number) {
  const list = el('ul', 'cq-reasons');
  const lines = result.reasons.map((field) => describe(field, data.specs[result.id])).filter((line) => line !== undefined);
  list.append(...lines.slice(0, count).map((line) => el('li', '', line)));
  return list;
}

/** Description and skill icons from the class showcase. */
function facts(id: string) {
  const source = document.querySelector(`[data-facts="${CSS.escape(id)}"]`)!;
  const copy = source.cloneNode(true) as HTMLElement;
  copy.removeAttribute('data-facts');
  copy.className = 'cq-facts';
  // The tooltip data stays with the original.
  copy.querySelectorAll('script').forEach((script) => script.remove());
  return copy;
}

function whyItFits(result: QuizResult) {
  const card = data.cards[result.id];
  const details = el('details', 'cq-why');
  const content = el('div');
  content.append(el('p', 'cq-identity', card.identity), reasons(result, 4), drawback(card));
  details.append(el('summary', '', 'Why this class fits you'), content);
  return details;
}

function drawback(card: QuizCard) {
  const note = el('p', 'cq-drawback');
  note.append(el('b', '', 'Worth knowing: '), card.drawback);
  return note;
}

function renderBest(result: QuizResult) {
  const card = data.cards[result.id];
  const best = $('[data-best]');
  best.style.setProperty('--accent', card.accent);
  const layer = art(card);
  const body = el('div', 'cq-best-body');
  body.append(
    heading(card, 'Your best match'),
    facts(result.id),
    guideLink(card, 'cq-button'),
    whyItFits(result),
  );
  best.replaceChildren(layer, body);
  best.classList.remove('has-clip');
  if (card.video) {
    const footage = el('div', 'cq-clip');
    layer.append(footage);
    best.classList.add('has-clip');
    clip = new LayerVideo(footage, card.video, !reducedMotion.matches, {
      onPlaying: () => {},
      onMissing: () => {
        footage.remove();
        best.classList.remove('has-clip');
      },
    });
  }
}

/** A smaller card; compact ones make up the bottom row. */
function renderOther(result: QuizResult, tag: string, compact = false) {
  const card = data.cards[result.id];
  const node = el('article', compact ? 'cq-card is-compact' : 'cq-card');
  node.style.setProperty('--accent', card.accent);
  const body = el('div', 'cq-card-body');
  body.append(heading(card, tag), facts(result.id), guideLink(card, 'cq-card-link'), whyItFits(result));
  node.append(art(card), body);
  return node;
}

function renderResults() {
  const specs = specsFor(data.specs, state.role);
  const results = rankSpecs(asked(), state.picks, specs, data.balance[state.role][state.mode]);
  const { matches, wildCard } = pickMatches(results, specs);
  $('[data-result-kicker]').textContent = `Your results · ${asked().length} questions`;
  renderBest(matches[0]);
  $('[data-second]').replaceChildren(renderOther(matches[1], 'Second match'));
  $('[data-third]').replaceChildren(renderOther(matches[2], 'Third match'));
  const others = matches.slice(3).map((match) => renderOther(match, 'Also worth a look', true));
  if (wildCard) {
    const card = renderOther(wildCard, 'Wild card', true);
    card.classList.add('is-wild');
    card.querySelector('.cq-card-head')!.after(el('p', 'cq-wild', 'Plays differently from your best match.'));
    others.push(card);
  }
  $('[data-others]').replaceChildren(...others);
  const quiz = data.quizzes[state.role]!;
  const extra = questionsFor(quiz, 'deep').length - questionsFor(quiz, 'short').length;
  $('[data-more]').hidden = state.mode === 'deep' || extra === 0;
  $('[data-more-count]').textContent = `${extra} extra`;
}

root.addEventListener('click', (event) => {
  const button = (event.target as Element).closest('button');
  if (!button) return;
  const { role, start } = button.dataset;
  if (role) {
    state.role = role as QuizRole;
    save();
    renderStart();
  } else if (start) {
    const mode = start as QuizMode;
    go({ view: 'ask', mode, order: shuffled(state.role, mode), index: 0, picks: {} });
  }
  else if ('back' in button.dataset) go(state.index === 0 ? { view: 'start' } : { index: state.index - 1 });
  else if ('next' in button.dataset) next();
  else if ('review' in button.dataset) go({ view: 'review' });
  else if ('finish' in button.dataset) go({ view: 'results' });
  else if ('leaveReview' in button.dataset) leaveReview();
  else if ('restart' in button.dataset) go({ view: 'start', order: [], index: 0, picks: {} });
  else if ('continue' in button.dataset) {
    const index = asked().length;
    go({ view: 'ask', mode: 'deep', order: shuffled(state.role, 'deep', state.order), index });
  }
});

document.addEventListener('keydown', (event) => {
  if (state.view !== 'ask' || event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
  if ((event.target as Element).closest?.('input, textarea, select, [contenteditable], dialog')) return;
  const answers = asked()[state.index].answers.length;
  const letter = event.key.length === 1 ? LETTERS.indexOf(event.key.toUpperCase()) : -1;
  const answer = letter >= 0 ? letter : /^[1-9]$/.test(event.key) ? Number(event.key) - 1 : -1;
  if (answer < 0 || answer >= answers) return;
  event.preventDefault();
  pick(answer);
});

render();
