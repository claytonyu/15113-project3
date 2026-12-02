/**
 * Browser entry point for the step 1 quiz. This is the only file that touches
 * the DOM; all rules live in src/logic and are driven through QuizSession.
 */
import { MIN_TAP_TARGET_PX } from './config.ts';
import { SAMPLE_SET } from './data/sampleSet.ts';
import { QuizSession, type AnswerResult } from './logic/quizSession.ts';

/** Looks up an element from index.html, failing loudly if the page and code disagree. */
function getElement(id: string): HTMLElement {
  const element = document.getElementById(id);
  if (!element) {
    throw new Error(`Missing #${id} in index.html`);
  }
  return element;
}

const session = new QuizSession(SAMPLE_SET);

const elements = {
  setName: getElement('set-name'),
  score: getElement('score'),
  questionScreen: getElement('question-screen'),
  prompt: getElement('prompt'),
  options: getElement('options'),
  revealScreen: getElement('reveal-screen'),
  verdict: getElement('verdict'),
  correctAnswer: getElement('correct-answer'),
  continueButton: getElement('continue-button'),
};

/** Shows the current question and its options. Null options are not displayed. */
function showQuestion(): void {
  elements.score.textContent = `Score: ${session.correctCount} / ${session.answeredCount}`;
  elements.prompt.textContent = session.currentQuestion.prompt;
  elements.options.replaceChildren();
  for (const option of session.options) {
    if (option === null) {
      continue;
    }
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = option;
    button.addEventListener('click', () => showReveal(session.choose(option)));
    elements.options.append(button);
  }
  elements.revealScreen.hidden = true;
  elements.questionScreen.hidden = false;
}

/** Shows the graded result. Nothing is applied until "Continue" is pressed. */
function showReveal(result: AnswerResult): void {
  elements.verdict.textContent = result.correct ? 'Correct!' : 'Wrong.';
  elements.verdict.className = result.correct ? 'correct' : 'wrong';
  elements.correctAnswer.textContent = `Answer: ${result.correctAnswer}`;
  elements.questionScreen.hidden = true;
  elements.revealScreen.hidden = false;
  // Focus lets desktop players press Enter to continue.
  elements.continueButton.focus();
}

elements.continueButton.addEventListener('click', () => {
  session.confirm();
  showQuestion();
});

document.documentElement.style.setProperty('--min-tap', `${MIN_TAP_TARGET_PX}px`);
elements.setName.textContent = SAMPLE_SET.name;
showQuestion();
