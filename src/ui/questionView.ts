/// <reference types="vite/client" />
// The reference above gives tsc Vite's types for the CSS import below.
/**
 * Reusable question screen: asks one question from a QuizSession inside a
 * container element, shows the reveal screen (with "I was right" / "I was
 * wrong" for typed answers), and reports the confirmed result on "Continue".
 * Display only: grading and recording happen in the session.
 */
import './questionView.css';
import { MIN_TAP_TARGET_PX } from '../config.ts';
import type { AnswerResult, AskedQuestion, QuizSession } from '../learning/quizSession.ts';

/**
 * Asks the session's next question in `container`, replacing its contents.
 * When the player presses "Continue", the container is emptied and
 * `onConfirmed` receives the final, recorded result. Returns a function that
 * removes the keyboard listener if the run ends while the question is open.
 */
export function askQuestion(
  container: HTMLElement,
  session: QuizSession,
  onConfirmed: (result: AnswerResult) => void,
  openQuestion: () => AskedQuestion = () => session.next(),
): () => void {
  const root = document.createElement('div');
  const keyboardListener = new AbortController();
  root.className = 'qv';
  root.style.setProperty('--min-tap', `${MIN_TAP_TARGET_PX}px`);
  container.replaceChildren(root);

  const asked = openQuestion();
  root.append(renderQuestion(asked, (answer) => {
    keyboardListener.abort();
    showReveal(session.submit(answer));
  }, keyboardListener.signal));
  // Focus right away, inside the tap that opened the question: iOS only opens
  // the keyboard for focus that happens during a user gesture.
  root.querySelector<HTMLInputElement>('.qv-input')?.focus();
  return () => keyboardListener.abort();

  /** Draws the reveal screen; redrawn after an override so the grade stays current. */
  function showReveal(result: AnswerResult): void {
    const continueButton = makeButton('Continue', () => {
      const final = session.confirm();
      container.replaceChildren();
      onConfirmed(final);
    });
    root.replaceChildren(renderReveal(asked, result, () => showReveal(session.override(!result.correct))), continueButton);
    // Focus lets desktop players press Enter to continue.
    continueButton.focus();
  }
}

/** The prompt plus option buttons (multiple choice) or a text box (typed). */
function renderQuestion(asked: AskedQuestion, onAnswer: (answer: string) => void, signal: AbortSignal): HTMLElement {
  const section = document.createElement('section');
  const prompt = document.createElement('h2');
  prompt.className = 'qv-prompt';
  prompt.textContent = asked.question.prompt;
  section.append(prompt);

  if (asked.format === 'mc') {
    const options = document.createElement('div');
    options.className = 'qv-options';
    for (const option of asked.options) {
      // Null slots mean the set was too small to fill them; they are not shown.
      if (option !== null) {
        options.append(makeButton(option, () => onAnswer(option)));
      }
    }
    section.append(options);
    return section;
  }

  const form = document.createElement('form');
  form.className = 'qv-typed';
  const input = document.createElement('input');
  input.type = 'text';
  input.className = 'qv-input';
  input.setAttribute('aria-label', 'Your answer');
  input.autocomplete = 'off';
  input.spellcheck = false;
  input.enterKeyHint = 'done';
  // Phone keyboards would otherwise capitalize and "fix" the answer being graded.
  input.setAttribute('autocapitalize', 'off');
  input.setAttribute('autocorrect', 'off');
  const submit = document.createElement('button');
  submit.type = 'submit';
  submit.textContent = 'Submit';
  form.append(input, submit);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    // Ignore blank submits so a stray Enter or tap does not cost a wrong answer.
    if (input.value.trim() === '') {
      return;
    }
    onAnswer(input.value);
  });
  section.append(form);
  keepAboveKeyboard(input, signal);
  return section;
}

/** Verdict, the player's answer, the correct answer, and the override button for typed answers. */
function renderReveal(asked: AskedQuestion, result: AnswerResult, onOverride: () => void): HTMLElement {
  const section = document.createElement('section');
  const verdict = document.createElement('p');
  verdict.className = `qv-verdict ${result.correct ? 'qv-correct' : 'qv-wrong'}`;
  verdict.setAttribute('role', 'status');
  verdict.textContent = result.correct ? 'Correct!' : 'Wrong.';
  if (result.overridden) {
    verdict.textContent += ' (changed by you)';
  }
  section.append(verdict);

  if (asked.format === 'typed') {
    section.append(makeText(`You typed: ${result.answer}`));
  } else if (!result.correct) {
    section.append(makeText(`You chose: ${result.answer}`));
  }
  section.append(makeText(`Answer: ${result.correctAnswer}`));
  if (asked.format === 'typed') {
    section.append(makeButton(result.correct ? 'I was wrong' : 'I was right', onOverride, 'qv-override'));
  }
  return section;
}

/**
 * Phone keyboards cover the bottom of the screen without always scrolling the
 * focused box into view, so re-scroll whenever the visible area shrinks.
 * The question view stops listening when the player submits or ends the run.
 */
function keepAboveKeyboard(input: HTMLInputElement, signal: AbortSignal): void {
  const viewport = window.visualViewport;
  const scroll = (): void => {
    if (document.activeElement === input) {
      input.scrollIntoView({ block: 'center' });
    }
  };
  input.addEventListener('focus', scroll, { signal });
  viewport?.addEventListener('resize', scroll, { signal });
}

function makeButton(label: string, onClick: () => void, className = ''): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = className;
  button.textContent = label;
  button.addEventListener('click', onClick);
  return button;
}

function makeText(text: string): HTMLParagraphElement {
  const paragraph = document.createElement('p');
  paragraph.textContent = text;
  return paragraph;
}
