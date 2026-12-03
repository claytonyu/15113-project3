/** Presents the recent learning history and most missed cards. */
import './statsView.css';
import { mostMissedQuestions, progressFor, recentAccuracy, type AccuracyPoint, type SetStats } from '../learning/stats.ts';
import type { QuestionSet } from '../model/question.ts';

const CHART_WIDTH = 520;
const CHART_HEIGHT = 220;
const LEFT = 66;
const RIGHT = CHART_WIDTH - 30;
const TOP = 22;
const BOTTOM = CHART_HEIGHT - 42;
const PIXEL_SCALE = 2;

/** Replaces a statistics screen with the current set's history. */
export function renderStats(container: HTMLElement, set: QuestionSet, stats: SetStats): void {
  const points = recentAccuracy(stats.log, stats.encounterCount);
  const accuracyHeading = document.createElement('h2');
  accuracyHeading.textContent = 'Recent accuracy';
  const missesHeading = document.createElement('h2');
  missesHeading.textContent = 'Most missed cards';
  const cards = mostMissedQuestions(set, stats);
  const missedList = document.createElement('ol');
  for (const question of cards) {
    const [shown, wrong] = progressFor(stats, question.id);
    const card = document.createElement('li');
    card.textContent = `${question.prompt} · Missed ${wrong} of ${shown}`;
    missedList.append(card);
  }
  const recentText = points.length > 0
    ? `${Math.round(points[points.length - 1]!.average * 100)}% correct over the last ${points.length} ${points.length === 1 ? 'answer' : 'answers'}.`
    : 'Answer questions to start tracking accuracy.';
  container.replaceChildren(accuracyHeading, paragraph(recentText));
  if (points.length > 0) container.append(accuracyChart(points));
  container.append(missesHeading, cards.length > 0 ? missedList : paragraph('No missed cards yet.'));
}

/** Gives the chart a compact, readable graph and a text legend. */
function accuracyChart(points: AccuracyPoint[]): HTMLElement {
  const figure = document.createElement('figure');
  const canvas = document.createElement('canvas');
  canvas.width = CHART_WIDTH * PIXEL_SCALE;
  canvas.height = CHART_HEIGHT * PIXEL_SCALE;
  const first = points[0]!.encounterNumber;
  const last = points[points.length - 1]!.encounterNumber;
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', `Correctness and running average for encounters ${first} through ${last}.`);
  const ctx = canvas.getContext('2d');
  if (ctx) drawAccuracy(ctx, points);
  const legend = document.createElement('figcaption');
  legend.textContent = 'Dots show each answer. The line shows the running average.';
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
  ctx.font = '15px system-ui, sans-serif';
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

  ctx.fillStyle = theme.getPropertyValue('--leaf').trim();
  for (const [index, point] of points.entries()) {
    ctx.beginPath();
    ctx.arc(x(index), y(point.grade), 3, 0, 2 * Math.PI);
    ctx.fill();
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
function paragraph(text: string): HTMLElement {
  const node = document.createElement('p');
  node.textContent = text;
  return node;
}
