/** Presents the recent learning history and most missed cards. */
import './statsView.css';
import {
  mostMissedQuestions, progressFor, recentAccuracy, statsOverview,
  type AccuracyPoint, type SetStats, type StatsOverview,
} from '../learning/stats.ts';
import type { QuestionSet } from '../model/question.ts';

const CHART_WIDTH = 520;
const CHART_HEIGHT = 220;
const LEFT = 66;
const RIGHT = CHART_WIDTH - 30;
const TOP = 22;
const BOTTOM = CHART_HEIGHT - 42;
const PIXEL_SCALE = 2;
const DOT = 6;

/** Replaces a statistics screen with the current set's history. */
export function renderStats(container: HTMLElement, set: QuestionSet, stats: SetStats): void {
  const points = recentAccuracy(stats.log, stats.encounterCount);
  const main = document.createElement('section');
  main.className = 'stats-main';
  main.setAttribute('aria-label', 'Recent accuracy');
  main.append(paragraph(overviewText(statsOverview(set, stats)), 'stats-overview'));
  if (points.length > 0) main.append(accuracyChart(points));

  const missed = document.createElement('section');
  missed.className = 'stats-missed';
  missed.setAttribute('aria-labelledby', 'missed-heading');
  const missesHeading = document.createElement('h2');
  missesHeading.id = 'missed-heading';
  missesHeading.textContent = 'Most missed cards';
  const cards = mostMissedQuestions(set, stats);
  const missedList = document.createElement('ol');
  missedList.className = 'missed-list';
  for (const question of cards) {
    const [shown, wrong] = progressFor(stats, question.id);
    const card = document.createElement('li');
    const prompt = document.createElement('span');
    prompt.className = 'missed-prompt';
    prompt.textContent = question.prompt;
    const meta = document.createElement('span');
    meta.className = 'missed-meta';
    meta.textContent = `Missed ${wrong} of ${shown}`;
    const bar = document.createElement('span');
    bar.className = 'missed-bar';
    bar.setAttribute('aria-hidden', 'true');
    bar.style.setProperty('--share', String(wrong / shown));
    card.append(prompt, meta, bar);
    missedList.append(card);
  }
  missed.append(missesHeading, cards.length > 0 ? missedList : paragraph('No missed cards yet.', 'stats-empty'));
  container.replaceChildren(main, missed);
}
/** Puts the set's totals into one plain sentence instead of a row of numbers. */
function overviewText(overview: StatsOverview): string {
  const { answered, cardsSeen, cardCount, recentCorrect, recentCount, currentStreak } = overview;
  if (answered === 0) return 'No answers yet for this set. Start a run to begin tracking accuracy.';
  const plural = (count: number, word: string) => `${count} ${count === 1 ? word : `${word}s`}`;
  const seen = `You have answered ${plural(answered, 'question')} and seen ${cardsSeen} of ${plural(cardCount, 'card')}.`;
  if (recentCount === 0) return seen;
  const recent = recentCount === answered
    ? `${recentCorrect} of them were correct`
    : `${recentCorrect} of your last ${recentCount} were correct`;
  const percent = Math.round(recentCorrect / recentCount * 100);
  const streak = currentStreak > 0 ? ` You are on a streak of ${currentStreak} correct.` : '';
  return `${seen} ${recent} (${percent}%).${streak}`;
}
/** Gives the chart a compact, readable graph and a text legend. */
function accuracyChart(points: AccuracyPoint[]): HTMLElement {
  const figure = document.createElement('figure');
  figure.className = 'slab chart';
  const canvas = document.createElement('canvas');
  canvas.width = CHART_WIDTH * PIXEL_SCALE;
  canvas.height = CHART_HEIGHT * PIXEL_SCALE;
  const first = points[0]!.encounterNumber;
  const last = points[points.length - 1]!.encounterNumber;
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', `Correctness and running average for encounters ${first} through ${last}.`);
  const ctx = canvas.getContext('2d');
  // Waits for the bundled face so the axis labels match the page.
  if (ctx) void document.fonts.ready.then(() => drawAccuracy(ctx, points));
  const legend = document.createElement('figcaption');
  legend.textContent = 'Each square is one answer, correct at the top and wrong at the bottom. The line shows the running average.';
  figure.append(canvas, legend);
  return figure;
}

/** Draws answer grades and the running average against the global encounter numbers. */
function drawAccuracy(ctx: CanvasRenderingContext2D, points: AccuracyPoint[]): void {
  ctx.scale(PIXEL_SCALE, PIXEL_SCALE);
  const theme = getComputedStyle(document.documentElement);
  const first = points[0]!.encounterNumber;
  const last = points[points.length - 1]!.encounterNumber;
  const x = (index: number) => points.length === 1 ? (LEFT + RIGHT) / 2 : LEFT + (RIGHT - LEFT) * index / (points.length - 1);
  const y = (grade: number) => BOTTOM - (BOTTOM - TOP) * grade;
  ctx.font = `15px ${theme.getPropertyValue('--font-read').trim() || 'system-ui, sans-serif'}`;
  ctx.fillStyle = theme.getPropertyValue('--ink').trim();
  ctx.textAlign = 'right';
  ctx.fillText('Correct', LEFT - 8, TOP + 5);
  ctx.fillText('Wrong', LEFT - 8, BOTTOM + 5);
  ctx.strokeStyle = theme.getPropertyValue('--line').trim();
  ctx.beginPath();
  ctx.moveTo(LEFT, TOP);
  ctx.lineTo(RIGHT, TOP);
  ctx.moveTo(LEFT, BOTTOM);
  ctx.lineTo(RIGHT, BOTTOM);
  ctx.stroke();

  ctx.strokeStyle = theme.getPropertyValue('--gold').trim();
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (const [index, point] of points.entries()) {
    if (index === 0) ctx.moveTo(x(index), y(point.average));
    else ctx.lineTo(x(index), y(point.average));
  }
  ctx.stroke();

  const right = theme.getPropertyValue('--leaf').trim();
  const wrong = theme.getPropertyValue('--rust').trim();
  for (const [index, point] of points.entries()) {
    // Square marks match the pixel art; half-grades take the closer color.
    ctx.fillStyle = point.grade >= 0.5 ? right : wrong;
    ctx.fillRect(Math.round(x(index)) - DOT / 2, Math.round(y(point.grade)) - DOT / 2, DOT, DOT);
  }
  ctx.fillStyle = theme.getPropertyValue('--ink').trim();
  if (first !== last) {
    ctx.textAlign = 'left';
    ctx.fillText(String(first), LEFT, BOTTOM + 21);
    ctx.textAlign = 'right';
    ctx.fillText(String(last), RIGHT, BOTTOM + 21);
  } else {
    ctx.textAlign = 'center';
    ctx.fillText(String(first), x(0), BOTTOM + 21);
  }
  ctx.textAlign = 'center';
  ctx.fillText('Encounter', (LEFT + RIGHT) / 2, CHART_HEIGHT - 3);
}

/** Creates a plain explanatory paragraph. */
function paragraph(text: string, className: string): HTMLElement {
  const node = document.createElement('p');
  node.className = className;
  node.textContent = text;
  return node;
}
