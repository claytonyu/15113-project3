# Prompt Log
This project was made for the course 15-114 Effective Coding with AI, as the final capstone, to demonstrate my learning of using AI tools effectively and with an ethical framework.

My own prompts are distributed throughout this file as monospaced text, underneath the relevant parts of the workflow.

## Models Used
- Browser - Claude Sonnet 5.5, Claude Haiku 5.5
- Kiro IDE - Claude Opus 5.5, Claude Sonnet 5.5
- VS Code Codex Extension - GPT 6.2/6.1 Sol, GPT 6.1 Terra

## Code Substantially Modified By Me
- During the first steps, I edited the Floor interface in src/model to include a width and height.
- I wanted type hinting and don't normally code in JS, so I weighed the pros and cons of switching to TS ([switchtots.md](prompts/switchtots.md)).

## Workflow
### Brainstorming
- Using Claude in the Browser, I brainstormed ideas for this project, including another path of generating questions directly from class material (see commit e5ff1e7).
```
The restriction of flashcards is that it's typically a one-to-one mapping; a question and a response. For many classes, that doesn't work. For example, for Cell Biology, you might need to know very well the proteins and interactions in a signalling pathway, or label diagrams of an epithelial cell.
```
```
<PDF of Cell Biology Lecture Course attached>
What's the best way to scrape a PDF like this to generate questions? Much of the content is image-based. Is there a way to do this in Python? Is it best to do use a chatbot? is there a way to do this without?
```
- Using Claude in the Browser & Kiro, I then investigated spaced repetition models.
```
It seems like leitner is not suited for this project, since I don't want length to be the main factor in choosing the next card. If it's not past the time to choose the next "box", what if we just choose the lowest-delay box in leitner? does this simplification make it more similar to another model?
```
```
I also want to revert from a harder question type to an easier one (same question content) if the question was answered wrong, and automatic boost to harder question type after a certain number of correct answers. Does this system work for that?
```

### Planning
- I handwrote most of the SPEC.md, and iterated over it with Claude in Kiro, answering any holes or major design questions.
```
Read over the SPEC (I'm not completely done) and ask me major design questions about gaps.
```
- This was the most tedious part of this project, since I didn't know exactly what I wanted yet, and AI models tend to ask a lot of clarifying questions.
```
1. Drop "explain" questions from the first prototype. Both MC + typed
2. Yes, boss appears every N floors.
3. I didn't think that through. I mean like a limited-floor challenge. No, not everyone should get the same dungeon. It's random, and not preset nor global. It should pull from a question set though, which is a collection of related questions.
4. Something like Quizlet's system. Not Leitner in the traditional sense, but wrong answers should come back more often, and answers which have been answered correctly should be given in a more difficult format (ex: typed instead of MC) after a certain number of correct answers.
5. Pull from a question set. For small question sets, don't worry about seeing the same few cards.
... (cut for brevity)
23. Run information is stored per floor.
24. For every checklist item, create tests in the tests folder and ensure they work. Note to spin off a subagent when that happens to not block the main conversation.
25. It uses that for the running graph. The graph's x axis is the ith encounter, where the rightmost is the most recent encounter. Each y point is either wrong or right (or in between if there are half-grades), and there should be a line that takes the running average.
```

### Building with Claude + Codex
- My SPEC documents (I decided to split them into multiple [specs](specs)) laid out an 8-step plan.
```
This SPEC is getting way too long. Think of a way to split it into multiple files (maximum 5, but go lower if possible) based on purpose. For example, the tables could probably go into another one. Keep a reference in the main SPEC.md to the other ones. Important: Organize them and keep enough information in the main SPEC.md so that a subagent given only one task only needs to read what it needs to read without putting the rest into context. Put all of them into a specs/ folder.
```
- I built the first four with Claude Opus 5.5 - this was the minimum viable product.
```
Read the SPECs. I'm planning to build this. tell me of any glaring errors or design issues that are necessary before you start making v1 (the first smallest working prototype
```
- I built steps 5-8 with codex, trying to parallelize agents that would not have many shared files (using a git worktree).
```
<two images attached>

Start planning a redesign of the level layout generator. Here are two pieces of main feedback, but you should come up with more changes (you may search up ideas and what other people have done):

1. Look at the first image. I don't want there to be extra stuff "behind" an exit -- it should always be in a dead end. Note that here, the player approaches from either the top or the left, and there's an extra door below.
2. Look at the second image, from the same level. I don't want this top connector - it is useless. Go back to one main path and others branching off.
```
- One feature I came up with was a DEBUG mode to test display issues and level generation without needing to worry about answering questions.
```
This isn't in the SPEC, so add it as a new section. Create a "debug" mode (this is similar to the map.html file previously created). Create two arrows on the HUD to allow the user to quickly flip between levels (when going to a previously-generated level, the old level and all its information should be there, if possible). If pressing the arrow to go deeper and the level hasn't been generated yet, let the user auto-generate the level instantaneously and enter it, even if the current level hasn't finished. Also bound the level skipping, with reason (ex can't go higher when only on the first floor, can't go lower when on the boss floor for study sprint). One caveat for skipping a level: if difficulty is determined based on #enemies killed, simulate killing the enemies before generating the next level. While fighting enemies, allow the user to simulate a correct answer and a wrong answer (still simulate the random rolls, though).
```
- I knew I didn't have the skills installed, but I didn't quite know which ones to install, so I asked Codex to search for them and prompt me.
```
For step 8, I want the UI, animation, sound, etc. systems to be easily maintainable and textures to be replaceable.
Theme: pixel art. Heroic but warm vibe. 
find skills relevant to anything here, like game-ui-design, frontend-design (if applicable), game-ui-frontend, and anything else. Before you install anything, ask for my permission. Do the same for sound, pixel art designing, etc.
You CAN use publicly available assets if they are copyright free. If so, cite them in the README.

Before you commit to anything, run it by me.
```

### Debugging + Iterating
- After building, there were many issues (many were visual, since it was hard for the agents to see & test issues)
```
It's still not clear what the goal is. Prioritize good game communication to the player, which can be implicit or explicit!

- Have a large title popup in the middle of the screen. This should detail the level number at level transition. Make this also popup (although make it smaller) for battle starts.
- Make texts bigger! Health popups should be bigger. If not already, double hits and misses should be very obvious (have popups, good sounds).
- Change the exit to a clearer texture tile. Make the instance of that tile have some sort of glowing effect in-game. Make the required enemy count float above the exit (ex: "0/2" for 0 killed out of 2.)
- Also, the wall tiles are still visually not linking. Look at the image attached. It's very obvious that the gray wall bits look like they are supposed to connect to something.
- The corners also don't have tiles. Make them have a tile to round out the silhouette.
```
- I switched back to Kiro and Claude to improve UX & UI
```
Sometimes, the underlying grid is visible on desktop, but not mobile. Is that because I selected something? How do I make that not happen?
```
```
Change these. After you finish, check your code over.

Make enemy hp appear above it, always.  
Make powerups actual visual icons, not just text.

Footstep sounds cut each other off.
```