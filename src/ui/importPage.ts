/** Handles the file picker and saves fully validated question sets locally. */
import { parseQuestionSetTsv } from '../learning/importTsv.ts';
import { openBrowserStorage } from '../persistence/storage.ts';

const form = document.querySelector<HTMLFormElement>('#import-form')!;
const nameInput = document.querySelector<HTMLInputElement>('#set-name')!;
const fileInput = document.querySelector<HTMLInputElement>('#tsv-file')!;
const submitButton = form.querySelector<HTMLButtonElement>('button')!;
const status = document.querySelector<HTMLElement>('#import-status')!;
const storage = openBrowserStorage();

/** Uses a fresh ID for each import, including on local HTTP development servers. */
function newSetId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return 'custom-' + Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** Reads the selected file, then saves the deck once all rows pass validation. */
async function importSelectedFile(event: SubmitEvent): Promise<void> {
  event.preventDefault();
  const file = fileInput.files?.[0];
  if (!file || submitButton.disabled) return;

  const name = nameInput.value;
  submitButton.disabled = true;
  status.textContent = 'Reading file…';
  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer());
    const set = parseQuestionSetTsv(text, name, newSetId());
    if (!storage.saveCustomSet(set)) throw new Error('This browser could not save the set.');
    status.textContent = `Saved “${set.name}” with ${set.questions.length} flashcard(s). Choose it from the game’s Question set menu.`;
    form.reset();
  } catch (error) {
    status.textContent = error instanceof TypeError
      ? 'Choose a valid UTF-8 TSV file.'
      : error instanceof Error ? error.message : 'Could not read the file.';
  } finally {
    submitButton.disabled = false;
  }
}

form.addEventListener('submit', importSelectedFile);
