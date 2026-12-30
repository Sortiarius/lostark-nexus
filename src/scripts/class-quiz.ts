/**
 * Runs the class selection quiz (`src/components/class-quiz/ClassQuiz.astro`): whole on `/class-selection/`,
 * and embedded in the showcase card of `/codex/`, where `onResults` draws the results.
 */
import {
  describe,
  pickMatches,
  playerProfile,
  profile,
  questionsFor,
  rankSpecs,
  specsFor,
  type QuizMode,
  type QuizQuestion,
  type QuizResult,
  type QuizRole,
} from "../lib/classQuiz";
import type { QuizCard, QuizData } from "../lib/classSelection";
import { LayerVideo } from "../lib/showcase/video";

type View = "start" | "ask" | "review" | "results";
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

export interface EmbeddedResults {
  role: QuizRole;
  results: QuizResult[];
  wildCard?: QuizResult;
  data: QuizData;
  /** Where to draw them: `[data-embedded-results]`. */
  container: HTMLElement;
}
export interface MountOptions {
  /** sessionStorage key, so the codex and the quiz page keep their own answers. */
  storageKey?: string;
  /** Inside another page: no full-page results, no jumping to the top of the page. */
  embedded?: boolean;
  onResults?: (results: EmbeddedResults) => void;
}
export interface MountedQuiz {
  readonly view: View;
  /** Picks the role on the start screen. Does nothing once a quiz is under way. */
  setRole(role: QuizRole): void;
  /** Draws the results again, after what they show (such as the shortlist) changed. */
  refresh(): void;
}

const LETTERS = "ABCDEFGH";
/** Long enough to see which answer was picked. */
const ADVANCE_MS = 260;

export function mountQuiz(
  root: HTMLElement,
  options: MountOptions = {},
): MountedQuiz {
  const STORAGE_KEY = options.storageKey ?? "class-quiz";
  const data: QuizData = JSON.parse(
    root.querySelector("[data-quiz-data]")!.textContent!,
  );
  const $ = <T extends HTMLElement = HTMLElement>(selector: string) =>
    root.querySelector<T>(selector)!;
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  const firstRole = Object.keys(data.quizzes)[0] as QuizRole;
  let state: State = load() ?? {
    view: "start",
    role: firstRole,
    mode: "short",
    order: [],
    index: 0,
    picks: {},
  };
  let advancing: number | undefined;
  let clip: LayerVideo | undefined;

  /** The questions of the current quiz, in the order they are asked. */
  const asked = () =>
    inOrder(questionsFor(data.quizzes[state.role]!, state.mode), state.order);

  function inOrder(questions: QuizQuestion[], order: string[]): QuizQuestion[] {
    return order.map((id) => questions.find((q) => q.id === id)!);
  }

  /** Question ids of a quiz in random order. Questions in `first` were already asked and stay in front. */
  function shuffled(
    role: QuizRole,
    mode: QuizMode,
    first: string[] = [],
  ): string[] {
    const rest = questionsFor(data.quizzes[role]!, mode)
      .map((q) => q.id)
      .filter((id) => !first.includes(id));
    for (let i = rest.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [rest[i], rest[j]] = [rest[j], rest[i]];
    }
    return [...first, ...rest];
  }

  /** Restores a quiz that was left or reloaded in this tab. Null when it no longer fits the questions. */
  function load(): State | null {
    try {
      const saved: State = JSON.parse(
        sessionStorage.getItem(STORAGE_KEY) ?? "null",
      );
      const quiz = saved && data.quizzes[saved.role];
      if (!quiz || !["short", "deep"].includes(saved.mode)) return null;
      if (saved.view === "start")
        return { ...saved, order: [], index: 0, picks: {} };
      const current = questionsFor(quiz, saved.mode);
      const sameQuestions =
        saved.order.length === current.length &&
        current.every((q) => saved.order.includes(q.id));
      if (!sameQuestions) return null;
      const questions = inOrder(current, saved.order);
      const picks = Object.fromEntries(
        questions
          .filter((q) => q.answers[saved.picks[q.id]])
          .map((q) => [q.id, saved.picks[q.id]]),
      );
      const firstOpen = questions.findIndex((q) => picks[q.id] === undefined);
      if (
        (saved.view === "results" || saved.view === "review") &&
        firstOpen >= 0
      )
        return { ...saved, picks, view: "ask", index: firstOpen };
      const limit = firstOpen < 0 ? questions.length - 1 : firstOpen;
      return {
        ...saved,
        picks,
        index: Math.max(0, Math.min(Number(saved.index) || 0, limit)),
      };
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

  function el<K extends keyof HTMLElementTagNameMap>(
    tag: K,
    className = "",
    text = "",
  ): HTMLElementTagNameMap[K] {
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
    const heading = root.querySelector<HTMLElement>(
      `[data-view="${state.view}"] [data-head]`,
    )!;
    heading.focus({ preventScroll: true });
    if (!options.embedded) window.scrollTo({ top: 0 });
    else {
      // Back to the top of the quiz when it has scrolled out of view.
      const top = root.getBoundingClientRect().top;
      if (top < 0) window.scrollBy({ top: top - 90 });
    }
  }

  function render() {
    for (const view of root.querySelectorAll<HTMLElement>("[data-view]"))
      view.hidden = view.dataset.view !== state.view;
    clip?.dispose();
    clip = undefined;
    if (state.view === "start") renderStart();
    else if (state.view === "ask") renderQuestion();
    else if (state.view === "review") renderReview();
    else renderResults();
  }

  function renderStart() {
    for (const button of root.querySelectorAll<HTMLButtonElement>(
      "[data-role]",
    )) {
      button.setAttribute(
        "aria-pressed",
        String(button.dataset.role === state.role),
      );
    }
    for (const count of root.querySelectorAll<HTMLElement>("[data-count]")) {
      count.textContent = String(
        questionsFor(data.quizzes[state.role]!, count.dataset.count as QuizMode)
          .length,
      );
    }
  }

  function answerButton(text: string, index: number, pressed: boolean) {
    const button = el("button", "cq-answer");
    button.type = "button";
    button.setAttribute("aria-pressed", String(pressed));
    button.style.setProperty("--i", String(index));
    const letter = el("span", "cq-letter", LETTERS[index]);
    letter.setAttribute("aria-hidden", "true");
    button.append(letter, el("span", "", text));
    return button;
  }

  function renderQuestion() {
    const questions = asked();
    const question = questions[state.index];
    const picked = state.picks[question.id];
    $("[data-prompt]").textContent = question.prompt;
    $("[data-number]").textContent =
      `${state.index + 1} of ${questions.length}`;
    $("[data-progress]").style.width =
      `${(100 * state.index) / questions.length}%`;
    updateActions();
    $("[data-answers]").replaceChildren(
      ...question.answers.map((answer, i) => {
        const button = answerButton(answer.text, i, i === picked);
        button.addEventListener("click", () => pick(i));
        return button;
      }),
    );
    // Restarts the entrance animation.
    const wrap = $("[data-question]");
    wrap.classList.remove("is-in");
    void wrap.offsetWidth;
    wrap.classList.add("is-in");
  }

  /** Shows what the player can do next. The last question waits for them, so they can review first. */
  function updateActions() {
    const questions = asked();
    const answered = state.picks[questions[state.index].id] !== undefined;
    const last = state.index === questions.length - 1;
    $("[data-next]").hidden = !answered || last;
    $("[data-finish]").hidden = !answered || !last;
    $(".cq-ask-actions [data-review]").hidden =
      Object.keys(state.picks).length === 0;
  }

  function renderReview() {
    const questions = asked();
    const list = $("[data-review-list]");
    list.replaceChildren(
      ...questions.flatMap((question, i) => {
        if (state.picks[question.id] === undefined) return [];
        const item = el("li");
        item.value = i + 1;
        const row = el("details", "cq-review-row");
        // Opening one row closes the others.
        row.name = "class-quiz-review";
        const summary = el("summary");
        const text = el("span");
        const chosen = el(
          "span",
          "cq-review-answer",
          question.answers[state.picks[question.id]].text,
        );
        text.append(el("b", "", question.prompt), chosen);
        summary.append(
          el("span", "cq-review-number", String(i + 1)),
          text,
          el("span", "cq-review-change", "Change"),
        );
        const answers = el("div", "cq-answers");
        answers.append(
          ...question.answers.map((answer, j) => {
            const button = answerButton(
              answer.text,
              j,
              j === state.picks[question.id],
            );
            button.addEventListener("click", () => {
              state.picks = { ...state.picks, [question.id]: j };
              save();
              chosen.textContent = answer.text;
              answers
                .querySelectorAll("button")
                .forEach((other, k) =>
                  other.setAttribute("aria-pressed", String(k === j)),
                );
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
    $("[data-leave-review]").textContent =
      open < 0 ? "See my results" : `Continue with question ${open + 1}`;
  }

  function leaveReview() {
    const open = asked().findIndex((q) => state.picks[q.id] === undefined);
    go(open < 0 ? { view: "results" } : { view: "ask", index: open });
  }

  function pick(answer: number) {
    // One answer per question, also on a double click.
    if (advancing !== undefined) return;
    state.picks = { ...state.picks, [asked()[state.index].id]: answer };
    save();
    $("[data-answers]")
      .querySelectorAll("button")
      .forEach((button, i) =>
        button.setAttribute("aria-pressed", String(i === answer)),
      );
    updateActions();
    if (state.index < asked().length - 1)
      advancing = window.setTimeout(next, ADVANCE_MS);
  }

  function next() {
    go({ index: state.index + 1 });
  }

  function icon(card: QuizCard) {
    const image = el("img", "cq-spec-icon");
    image.alt = "";
    image.src = card.icon ?? card.emblem;
    return image;
  }

  function guideLink(card: QuizCard, className: string) {
    const link = el("a", `cq-guide ${className}`);
    const inner = el("span", "cq-guide-text");
    if (card.link.kicker) inner.append(el("small", "", card.link.kicker));
    inner.append(el("b", "", card.link.label));
    const arrow = el("span", "cq-guide-arrow", card.link.external ? "↗" : "→");
    arrow.setAttribute("aria-hidden", "true");
    link.append(inner, arrow);
    link.href = card.link.href;
    if (card.link.external) {
      link.target = "_blank";
      link.rel = "noopener noreferrer";
    }
    link.setAttribute(
      "aria-label",
      `${card.link.kicker ?? ""} ${card.link.label}: ${card.label} ${card.title}`.trim(),
    );
    return link;
  }

  function heading(card: QuizCard, tag: string) {
    const head = el("div", "cq-card-head");
    const names = el("div");
    names.append(el("p", "cq-tag", tag), el("h3", "cq-class", card.title));
    const spec = el("p", "cq-spec");
    spec.append(icon(card), card.label);
    names.append(spec);
    head.append(names);
    return head;
  }

  function art(card: QuizCard) {
    const layer = el("div", "cq-art");
    layer.setAttribute("aria-hidden", "true");
    if (card.art) {
      const image = el("img", "cq-cutout");
      image.alt = "";
      image.src = card.art;
      image.style.objectPosition = card.focus;
      layer.append(image);
    }
    return layer;
  }

  function svg(tag: string, attributes: Record<string, string | number>) {
    const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [name, value] of Object.entries(attributes))
      node.setAttribute(name, String(value));
    return node;
  }

  /** Radar chart of what a spec is like, on the 1-5 scores, with the player's answers drawn over it. */
  function chart(id: string) {
    const values = profile(state.role, data.specs[id]);
    const player = playerProfile(state.role, asked(), state.picks, data.specs);
    const [x, y, radius] = [150, 112, 80];
    const point = (i: number, distance: number) => {
      const angle = (2 * Math.PI * i) / values.length - Math.PI / 2;
      return [
        x + distance * Math.cos(angle),
        y + distance * Math.sin(angle),
      ].map((n) => Math.round(n * 10) / 10);
    };
    const shape = (distance: (i: number) => number) =>
      values.map((_, i) => point(i, distance(i)).join()).join(" ");
    const summary = values
      .map(
        ({ label, value }, i) =>
          `${label} ${value} of 5, your answers ${player[i].value?.toFixed(1) ?? "not asked"}`,
      )
      .join("; ");
    const root = svg("svg", {
      class: "cq-chart",
      viewBox: `0 0 300 ${Math.max(...values.map((_, i) => point(i, radius)[1])) + 30}`,
      role: "img",
      "aria-label": `Class profile: ${summary}`,
    });
    for (const ring of [1, 2, 3, 4, 5])
      root.append(
        svg("polygon", {
          class: "cq-chart-ring",
          points: shape(() => (radius * ring) / 5),
        }),
      );
    values.forEach((_, i) => {
      const [x2, y2] = point(i, radius);
      root.append(
        svg("line", { class: "cq-chart-ring", x1: x, y1: y, x2, y2 }),
      );
    });
    root.append(
      svg("polygon", {
        class: "cq-chart-area",
        points: shape((i) => (radius * values[i].value) / 5),
      }),
    );
    values.forEach(({ label, value }, i) => {
      const [cx, cy] = point(i, (radius * value) / 5);
      const [tx, ty] = point(i, radius + 12);
      const side = Math.abs(tx - x) < 5 ? "middle" : tx > x ? "start" : "end";
      const text = svg("text", {
        x: tx,
        y: ty + (side !== "middle" ? 4 : ty > y ? 9 : 0),
        "text-anchor": side,
      });
      text.textContent = label;
      root.append(
        svg("circle", { class: "cq-chart-dot", cx, cy, r: 3.5 }),
        text,
      );
    });
    // The player's line skips corners their answers said nothing about.
    const known = player.flatMap(({ value }, i) =>
      value === undefined ? [] : [point(i, (radius * value) / 5)],
    );
    if (known.length > 2)
      root.append(
        svg("polygon", {
          class: "cq-chart-you",
          points: known.map((p) => p.join()).join(" "),
        }),
      );
    for (const [cx, cy] of known)
      root.append(svg("circle", { class: "cq-chart-you-dot", cx, cy, r: 3 }));

    const figure = el("figure", "cq-profile");
    const legend = el("figcaption");
    legend.append(
      el("span", "is-class", data.cards[id].title),
      el("span", "is-you", "Your answers"),
    );
    const skipped = player
      .filter(({ value }) => value === undefined)
      .map(({ label }) => label.toLowerCase());
    if (skipped.length)
      legend.append(
        el(
          "small",
          "",
          `Your answers didn't cover ${new Intl.ListFormat("en").format(skipped)}.`,
        ),
      );
    figure.append(root, legend);
    return figure;
  }

  function reasons(result: QuizResult, count: number) {
    const list = el("ul", "cq-reasons");
    const lines =
      data.cards[result.id].strengths ??
      result.reasons
        .map((field) => describe(field, data.specs[result.id]))
        .filter((line) => line !== undefined);
    list.append(...lines.slice(0, count).map((line) => el("li", "", line)));
    return list;
  }

  /** Description and skill icons from the class showcase. */
  function facts(id: string) {
    const source = document.querySelector(`[data-facts="${CSS.escape(id)}"]`)!;
    const copy = source.cloneNode(true) as HTMLElement;
    copy.removeAttribute("data-facts");
    copy.className = "cq-facts";
    // The tooltip data stays with the original.
    copy.querySelectorAll("script").forEach((script) => script.remove());
    return copy;
  }

  function whyItFits(result: QuizResult, withChart = false) {
    const card = data.cards[result.id];
    const details = el("details", "cq-why");
    const content = el("div");
    content.append(
      el("p", "cq-identity", card.identity),
      reasons(result, 4),
      drawback(card),
    );
    if (withChart) content.append(chart(result.id));
    details.append(el("summary", "", "Why this class fits you"), content);
    return details;
  }

  function drawback(card: QuizCard) {
    const note = el("p", "cq-drawback");
    note.append(el("b", "", "Worth knowing: "), card.drawback);
    return note;
  }

  function renderBest(result: QuizResult) {
    const card = data.cards[result.id];
    const best = $("[data-best]");
    best.style.setProperty("--accent", card.accent);
    const layer = art(card);
    const body = el("div", "cq-best-body");
    body.append(
      heading(card, "Your best match"),
      facts(result.id),
      chart(result.id),
      guideLink(card, "is-main"),
      whyItFits(result),
    );
    best.replaceChildren(layer, body);
    best.classList.remove("has-clip");
    if (card.video) {
      const footage = el("div", "cq-clip");
      layer.append(footage);
      best.classList.add("has-clip");
      clip = new LayerVideo(footage, card.video, !reducedMotion.matches, {
        onPlaying: () => {},
        onMissing: () => {
          footage.remove();
          best.classList.remove("has-clip");
        },
      });
    }
  }

  /** A smaller card; compact ones make up the bottom row. */
  function renderOther(result: QuizResult, tag: string, compact = false) {
    const card = data.cards[result.id];
    const node = el("article", compact ? "cq-card is-compact" : "cq-card");
    node.style.setProperty("--accent", card.accent);
    const body = el("div", "cq-card-body");
    body.append(
      heading(card, tag),
      facts(result.id),
      guideLink(card, ""),
      whyItFits(result, true),
    );
    node.append(art(card), body);
    return node;
  }

  function renderResults() {
    const specs = specsFor(data.specs, state.role);
    const results = rankSpecs(
      asked(),
      state.picks,
      specs,
      data.balance[state.role][state.mode],
    );
    const { matches, wildCard } = pickMatches(results, specs);
    $("[data-result-kicker]").textContent =
      `Your results · ${asked().length} questions`;
    const quiz = data.quizzes[state.role]!;
    const extra =
      questionsFor(quiz, "deep").length - questionsFor(quiz, "short").length;
    $("[data-more]").hidden = state.mode === "deep" || extra === 0;
    $("[data-more-count]").textContent = `${extra} extra`;
    if (options.embedded) {
      options.onResults?.({
        role: state.role,
        results: matches,
        wildCard,
        data,
        container: $("[data-embedded-results]"),
      });
      return;
    }
    renderBest(matches[0]);
    $("[data-second]").replaceChildren(renderOther(matches[1], "Second match"));
    $("[data-third]").replaceChildren(renderOther(matches[2], "Third match"));
    // There are only four supports, so the last card is simply the fourth.
    const lastOne = Object.keys(specs).length <= 4;
    $("[data-others-title]").textContent = lastOne
      ? "And the fourth support"
      : "You might also love";
    const others = matches
      .slice(3)
      .map((match) =>
        renderOther(
          match,
          lastOne ? "Fourth match" : "Also worth a look",
          true,
        ),
      );
    if (wildCard) {
      const card = renderOther(wildCard, "Wild card", true);
      card.classList.add("is-wild");
      card
        .querySelector(".cq-card-head")!
        .after(el("p", "cq-wild", "Plays differently from your best match."));
      others.push(card);
    }
    $("[data-others]").replaceChildren(...others);
  }

  root.addEventListener("click", (event) => {
    const button = (event.target as Element).closest("button");
    if (!button) return;
    const { role, start } = button.dataset;
    if (role) {
      state.role = role as QuizRole;
      save();
      renderStart();
    } else if (start) {
      const mode = start as QuizMode;
      go({
        view: "ask",
        mode,
        order: shuffled(state.role, mode),
        index: 0,
        picks: {},
      });
    } else if ("back" in button.dataset)
      go(state.index === 0 ? { view: "start" } : { index: state.index - 1 });
    else if ("next" in button.dataset) next();
    else if ("review" in button.dataset) go({ view: "review" });
    else if ("finish" in button.dataset) go({ view: "results" });
    else if ("leaveReview" in button.dataset) leaveReview();
    else if ("restart" in button.dataset)
      go({ view: "start", order: [], index: 0, picks: {} });
    else if ("continue" in button.dataset) {
      const index = asked().length;
      go({
        view: "ask",
        mode: "deep",
        order: shuffled(state.role, "deep", state.order),
        index,
      });
    }
  });

  document.addEventListener("keydown", (event) => {
    // An embedded quiz listens only while it is on screen.
    if (!root.isConnected || !root.offsetParent) return;
    if (
      state.view !== "ask" ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey ||
      event.repeat
    )
      return;
    if (
      (event.target as Element).closest?.(
        "input, textarea, select, [contenteditable], dialog",
      )
    )
      return;
    const answers = asked()[state.index].answers.length;
    const letter =
      event.key.length === 1 ? LETTERS.indexOf(event.key.toUpperCase()) : -1;
    const answer =
      letter >= 0
        ? letter
        : /^[1-9]$/.test(event.key)
          ? Number(event.key) - 1
          : -1;
    if (answer < 0 || answer >= answers) return;
    event.preventDefault();
    pick(answer);
  });

  render();
  return {
    get view() {
      return state.view;
    },
    setRole(role) {
      if (state.view !== "start" || !data.quizzes[role]) return;
      state.role = role;
      save();
      renderStart();
    },
    refresh() {
      if (state.view === "results") renderResults();
    },
  };
}
