/** Manages device-local question sets, the next run's selection, and TSV imports. */
import './theme.css';
import './menus.css';
import { loadBundledQuestionSets } from '../data/sampleSet.ts';
import { parseQuestionSetTsv } from '../learning/importTsv.ts';
import type { Question, QuestionSet } from '../model/question.ts';
import { openBrowserStorage, type QuestionLibrary } from '../persistence/storage.ts';

const storage = openBrowserStorage();
const status = document.querySelector<HTMLElement>('#import-status')!;
const setList = document.querySelector<HTMLElement>('#set-list')!;
const selectionHelp = document.querySelector<HTMLElement>('#selection-help')!;
const createForm = document.querySelector<HTMLFormElement>('#create-set-form')!;
const newSetName = document.querySelector<HTMLInputElement>('#new-set-name')!;
const editor = document.querySelector<HTMLElement>('#set-editor')!;
const editorHeading = document.querySelector<HTMLElement>('#editor-heading')!;
const renameForm = document.querySelector<HTMLFormElement>('#rename-set-form')!;
const editSetName = document.querySelector<HTMLInputElement>('#edit-set-name')!;
const questionList = document.querySelector<HTMLElement>('#question-list')!;
const questionForm = document.querySelector<HTMLFormElement>('#question-form')!;
const questionHeading = document.querySelector<HTMLElement>('#question-heading')!;
const promptInput = document.querySelector<HTMLTextAreaElement>('#question-prompt')!;
const canonicalAnswer = document.querySelector<HTMLInputElement>('#canonical-answer')!;
const alternateAnswers = document.querySelector<HTMLTextAreaElement>('#alternate-answers')!;
const saveQuestion = document.querySelector<HTMLButtonElement>('#save-question')!;
const cancelQuestion = document.querySelector<HTMLButtonElement>('#cancel-question')!;
const importForm = document.querySelector<HTMLFormElement>('#import-form')!;
const importTarget = document.querySelector<HTMLSelectElement>('#import-target')!;
const importSetName = document.querySelector<HTMLInputElement>('#set-name')!;
const importNameRow = document.querySelector<HTMLElement>('#import-name-row')!;
const fileInput = document.querySelector<HTMLInputElement>('#tsv-file')!;
const importButton = importForm.querySelector<HTMLButtonElement>('button')!;

let editingSetId: string | null = null;
let editingQuestionId: string | null = null;
let libraryReady = false;

/** Generates IDs independently of a card's position and works on local HTTP servers. */
function newId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** Resolves a set again at write time in case another tab deleted it. */
function requireSet(library: QuestionLibrary, id: string | null): QuestionSet {
  const set = library.sets.find((candidate) => candidate.id === id);
  if (!set) throw new Error('This set is no longer available.');
  return set;
}

/** Saves one change using the latest library, serializing writes across tabs where supported. */
async function changeLibrary(change: (library: QuestionLibrary) => void, message: string): Promise<boolean> {
  if (!libraryReady) {
    status.textContent = 'Question examples are still loading.';
    return false;
  }
  const save = () => {
    const library = storage.loadQuestionLibrary();
    change(library);
    const playableIds = new Set(library.sets.filter((set) => set.questions.length > 0).map(({ id }) => id));
    library.selectedIds = library.selectedIds.filter((id) => playableIds.has(id));
    if (!storage.saveQuestionLibrary(library)) throw new Error('This browser could not save the change.');
  };

  try {
    if (navigator.locks) await navigator.locks.request('dungeon-flashcards:question-library', save);
    else save();
    status.textContent = message;
    return true;
  } catch (error) {
    status.textContent = error instanceof Error ? error.message : 'This browser could not save the change.';
    return false;
  } finally {
    renderLibrary();
  }
}

/** Creates a non-submitting button for a set or card action. */
function actionButton(label: string, action: () => void, variant = ''): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = `btn btn-small ${variant}`.trim();
  button.textContent = label;
  button.addEventListener('click', action);
  return button;
}

/** Refreshes the selectable sets and import targets without clearing drafts. */
function renderLibrary(): void {
  const { sets, selectedIds } = storage.loadQuestionLibrary();
  selectionHelp.textContent = selectedIds.length === 0
    ? 'Select at least one set with flashcards to start a new run.'
    : `${selectedIds.length} of ${sets.length} sets selected for your next run.`;

  const rows = sets.map((set) => {
    const row = document.createElement('li');
    row.classList.toggle('is-editing', set.id === editingSetId);
    const label = document.createElement('label');
    label.className = 'row-main';
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.checked = selectedIds.includes(set.id);
    checkbox.disabled = set.questions.length === 0;
    checkbox.addEventListener('change', async () => {
      const checked = checkbox.checked;
      await changeLibrary((library) => {
        requireSet(library, set.id);
        const selected = new Set(library.selectedIds);
        if (checked) selected.add(set.id);
        else selected.delete(set.id);
        library.selectedIds = [...selected];
      }, 'Selection saved.');
      Array.from(setList.querySelectorAll('input'))[sets.indexOf(set)]?.focus();
    });
    const count = set.questions.length;
    const name = document.createElement('span');
    name.className = 'row-title';
    name.textContent = set.name;
    const detail = document.createElement('span');
    detail.className = 'row-detail';
    detail.textContent = count === 0 ? 'No cards yet' : `${count} ${count === 1 ? 'card' : 'cards'}`;
    label.append(checkbox, name, detail);
    row.append(label, actionButton('Edit', () => openEditor(set.id)));
    return row;
  });
  setList.replaceChildren(...rows);

  const destination = importTarget.value;
  importTarget.replaceChildren(new Option('New set', ''), ...sets.map((set) => new Option(set.name, set.id)));
  if (sets.some(({ id }) => id === destination)) importTarget.value = destination;
  updateImportTarget();

  if (editingSetId && !sets.some(({ id }) => id === editingSetId)) {
    editingSetId = null;
    editor.hidden = true;
  }
}

/** Updates the editor with the current contents of the open set. */
function renderEditor(): void {
  const set = storage.loadQuestionLibrary().sets.find(({ id }) => id === editingSetId);
  editor.hidden = !set;
  if (!set) return;
  editorHeading.textContent = set.name;
  editSetName.value = set.name;
  if (set.questions.length === 0) {
    const empty = document.createElement('li');
    empty.className = 'row-empty';
    empty.textContent = 'No questions yet. Add one below or import a TSV file.';
    questionList.replaceChildren(empty);
    return;
  }
  questionList.replaceChildren(...set.questions.map((question) => {
    const item = document.createElement('li');
    item.dataset.id = question.id;
    item.classList.toggle('is-editing', question.id === editingQuestionId);
    const text = document.createElement('div');
    text.className = 'row-main';
    const prompt = document.createElement('span');
    prompt.className = 'row-title';
    prompt.textContent = question.prompt;
    const [answer, ...alternates] = question.answers;
    const answers = document.createElement('span');
    answers.className = 'row-detail';
    answers.textContent = alternates.length > 0
      ? `Answer: ${answer}. Also accepts ${alternates.join(', ')}.`
      : `Answer: ${answer}`;
    text.append(prompt, answers);
    const actions = document.createElement('div');
    actions.className = 'row-actions';
    actions.append(
      actionButton('Edit', () => editQuestion(question)),
      actionButton('Delete', () => deleteQuestion(set.id, question), 'btn-danger'),
    );
    item.append(text, actions);
    return item;
  }));
}

/** Opens a set and clears the question form for a new card. */
function openEditor(id: string): void {
  editingSetId = id;
  editQuestion();
  renderLibrary();
  renderEditor();
  editorHeading.focus();
}

/** Loads an existing card into the form or switches to adding a new one. */
function editQuestion(question?: Question): void {
  editingQuestionId = question?.id ?? null;
  for (const row of questionList.querySelectorAll<HTMLElement>('li[data-id]')) {
    row.classList.toggle('is-editing', row.dataset.id === editingQuestionId);
  }
  questionHeading.textContent = question ? 'Edit question' : 'Add a question';
  saveQuestion.textContent = question ? 'Save question' : 'Add question';
  cancelQuestion.hidden = !question;
  promptInput.value = question?.prompt ?? '';
  canonicalAnswer.value = question?.answers[0] ?? '';
  alternateAnswers.value = question?.answers.slice(1).join('\n') ?? '';
  if (question) promptInput.focus();
}

/** Creates an empty, editable set. */
async function createSet(event: SubmitEvent): Promise<void> {
  event.preventDefault();
  const name = newSetName.value.trim();
  const id = newId();
  if (await changeLibrary((library) => {
    if (!name) throw new Error('Enter a name for the new set.');
    library.sets.push({ id, name, questions: [] });
  }, 'Set created.')) {
    createForm.reset();
    openEditor(id);
  }
}

/** Changes a set's name while preserving its questions and identity. */
async function renameSet(event: SubmitEvent): Promise<void> {
  event.preventDefault();
  const id = editingSetId;
  const name = editSetName.value.trim();
  if (await changeLibrary((library) => {
    if (!name) throw new Error('Enter a name for this set.');
    requireSet(library, id).name = name;
  }, 'Set renamed.')) renderEditor();
}

/** Confirms removal of the open set from the library. */
async function deleteSet(): Promise<void> {
  const id = editingSetId;
  if (!id || !window.confirm('Delete this set and all its questions?')) return;
  if (await changeLibrary((library) => {
    requireSet(library, id);
    library.sets = library.sets.filter((set) => set.id !== id);
  }, 'Set deleted.')) newSetName.focus();
}

/** Saves a new card or updates the existing card under the same ID. */
async function saveCard(event: SubmitEvent): Promise<void> {
  event.preventDefault();
  const setId = editingSetId;
  const questionId = editingQuestionId;
  const prompt = promptInput.value.trim();
  const answer = canonicalAnswer.value.trim();
  const alternates = alternateAnswers.value.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  if (await changeLibrary((library) => {
    if (!prompt || !answer) throw new Error('Enter a question and a canonical answer.');
    const set = requireSet(library, setId);
    const card: Question = { id: questionId ?? newId(), type: 'recall', prompt, answers: [answer, ...alternates] };
    if (questionId === null) {
      set.questions.push(card);
    } else {
      const index = set.questions.findIndex(({ id }) => id === questionId);
      if (index === -1) throw new Error('This question is no longer available.');
      set.questions[index] = card;
    }
  }, questionId === null ? 'Question added.' : 'Question updated.')) {
    if (editingSetId !== setId) return;
    editQuestion();
    renderEditor();
    promptInput.focus();
  }
}

/** Confirms removal of one card while leaving the other card IDs intact. */
async function deleteQuestion(setId: string, question: Question): Promise<void> {
  if (!window.confirm(`Delete “${question.prompt}”?`)) return;
  if (await changeLibrary((library) => {
    const set = requireSet(library, setId);
    set.questions = set.questions.filter(({ id }) => id !== question.id);
  }, 'Question deleted.')) {
    if (editingQuestionId === question.id) editQuestion();
    renderEditor();
    editorHeading.focus();
  }
}

/** Only an import into a new set needs a name. */
function updateImportTarget(): void {
  const newSet = importTarget.value === '';
  importNameRow.hidden = !newSet;
  importSetName.required = newSet;
}

/** Appends a validated TSV using fresh IDs for every imported card. */
async function importSelectedFile(event: SubmitEvent): Promise<void> {
  event.preventDefault();
  const file = fileInput.files?.[0];
  if (!file || importButton.disabled) return;

  const targetId = importTarget.value;
  const name = importSetName.value;
  importButton.disabled = true;
  status.textContent = 'Reading file…';
  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer());
    const imported = parseQuestionSetTsv(text, targetId ? 'Existing set' : name, targetId || newId());
    const questions = imported.questions.map((question) => ({ ...question, id: newId() }));
    const count = questions.length;
    if (await changeLibrary((library) => {
      if (targetId) {
        const set = requireSet(library, targetId);
        set.questions = [...set.questions, ...questions];
      } else {
        library.sets.push({ ...imported, questions });
      }
    }, `Imported ${count} ${count === 1 ? 'flashcard' : 'flashcards'}.`)) {
      importForm.reset();
      updateImportTarget();
      openEditor(imported.id);
    }
  } catch (error) {
    status.textContent = error instanceof TypeError
      ? 'Choose a valid UTF-8 TSV file.'
      : error instanceof Error ? error.message : 'Could not read the file.';
  } finally {
    importButton.disabled = false;
  }
}

createForm.addEventListener('submit', createSet);
renameForm.addEventListener('submit', renameSet);
document.querySelector('#delete-set')!.addEventListener('click', deleteSet);
questionForm.addEventListener('submit', saveCard);
cancelQuestion.addEventListener('click', () => {
  editQuestion();
  promptInput.focus();
});
importTarget.addEventListener('change', updateImportTarget);
importForm.addEventListener('submit', importSelectedFile);
window.addEventListener('storage', renderLibrary);
window.addEventListener('pageshow', (event) => {
  if (event.persisted) {
    renderLibrary();
    renderEditor();
  }
});

/** Loads bundled examples before exposing library management controls. */
async function initializeLibrary(): Promise<void> {
  status.textContent = 'Loading question examples…';
  try {
    await storage.initializeQuestionLibrary(loadBundledQuestionSets);
    libraryReady = true;
    status.textContent = '';
  } catch {
    status.textContent = 'Bundled question examples could not be loaded. Reload to try again.';
  }
  renderLibrary();
}

void initializeLibrary();
