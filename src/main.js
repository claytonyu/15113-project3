/**
 * Browser entry point for the step 1 quiz. This is the only file that touches
 * the DOM; all rules live in src/logic and are driven through QuizSession.
 */
import { MIN_TAP_TARGET_PX } from './config.js';
import { SAMPLE_SET } from './data/sampleSet.js';
import { QuizSession } from './logic/quizSession.js';

const session = new QuizSession(SAMPLE_SET);

const elements = {
  setName: document.getElementById('set-name'),
  score: document.getElementById('score'),
  questionScreen: document.getElementById('question-screen'),
  prompt: document.getElementById('prompt'),
  options: document.getElementById('options'),
  revealScreen: document.getElementById('reveal-screen'),
  verdict: document.getElementById('verdict'),
  correctAnswer: document.getElementById('correct-answer'),
  continueButton: document.getElementById('continue-button'),
};

/** Shows the current question and its options. Null options are not displayed. */
function showQuestion() {
  elements.score.textContent = `Score: ${session.correctCount} / ${session.answeredCount}`;
  elements.prompt.textContent = session.currentQuestion.prompt;
  elements.options.replaceChildren();
  for (const option of session.options.filter((option) => option !== null)) {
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
function showReveal(result) {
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
