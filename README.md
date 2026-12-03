# 15-114 Final Capstone - Quizblade
*Note: This project was originally made for the course 15-114 Effective Coding with AI.*

Quizblade is a dungeon crawler-like learning game where in order to fight, you must answer a quiz question. You're stuck in a cavern and have to fight multiple levels of enemies until you face the boss at the end!

<p align="center">
    <img src="readme_screenshots/screenshot_map.png" width="50%">
</p>


## How to Play
Visit [https://claytonyu.github.io/quizblade/](https://claytonyu.github.io/quizblade/) to see the webapp. (Works on both desktop and mobile)

Choose *Study Sprint* to play seven-floor run (~15 minutes), or play an *Endless Run*!

To beat a level, you'll need to defeat a certain number of enemies on the main path. Run into them by moving with WASD, the arrow keys, or tapping.
Correct answers attack the enemies, but incorrect answers damage you. There's some randomness in this game to keep you on edge!
Level up and gain health as you win, and attack optional enemies and unlock chests to get powerups.


## Weighted Scheduling Model for Questions
Each question is first presented to you as a multiple-choice question, pulled randomly from the question set you select. Drawing from similar learning platforms, the questions you get incorrect are more likely to show up and get reinforced.
<p align="center">
    <img src="readme_screenshots/screenshot_question.png" width="30%">
</p>
Once you've answered a question correctly a few times, that question will appear to you as a typed-answer question (testing your recall, instead of recognition)!

I'm most proud of this feature because I spent a while looking up models similar to spaced repetition systems (including Leitner, SM-2, Duolingo's half-life method) and tweaking it with Claude to produce something that works in this game.


## Custom Question Sets
On the front page, press "Manage Question Sets" to manage the question sets your questions are randomly chosen from. You start off with five question sets, but you can edit them, and create your own!

<p align="center">
    <img src="readme_screenshots/screenshot_setmanager.png" width="50%">
</p>

This is the "database" part of the project - these question sets are stored and retrieved from the browser's localStorage. Users can also import their own as a `.tsv` file.

### TSV Format For Questions
Each line is a question with three mandatory components, separated by tabs.
- Question type: `recall` (only question type as of now)
- Question prompt
- Question answers: If multiple are accepted, separate them with tabs. The first one is the canonical one, and will show up on MCQs.

**Example:**
```
recall	What is the capital of the United States?	Washington, D.C.	Washington DC
```


## Statistics
The web app tracks your past 50 answers and displays a graph showing which ones were correct or incorrect. It also shows your most missed cards. Click "Learning Stats" on the front page to view them!

<p align="center">
    <img src="readme_screenshots/screenshot_statistics.png" width="80%">
</p>

# Logistics

## How to Run Locally
To run this project locally, install Node.js version 26. Then run:
```bash
npm install
npm run dev
```
Open the URL that is printed. This is likely [http://localhost:5173](http://localhost:5173).

The app has no backend or API keys. All data stays in the browser's localStorage.

## AI Usage
The majority of this project's code was created and edited with assistance with generative AI. Throughout this process, I used a variety of methods, including Codex in the terminal, Claude in the Kiro IDE, and Claude in the browser. See the [`prompt_log.md`](prompt_log.md) for more information, and the [`prompts`](prompts) folder for more verbatim prompts.


## Criteria
Given more time, I would have liked to expand on the project to include a backend and more student performance visualization (see [`REFLECTION.md`](REFLECTION.md) for more information). I also understand that a browser's localStorage might be a rudimentary database.
However, I believe I make up for this in the complexity of other parts: the procedural level generator, and the question selector (using student performance to inform weights of questions).

## Asset credits
Some of this citation was AI-generated.

Music: "Chase" Kevin MacLeod (incompetech.com)
Licensed under Creative Commons: By Attribution 4.0 License
http://creativecommons.org/licenses/by/4.0/

The game and preview include the following assets by Kenney (Kenney Vleugels), released under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). Copies were sourced [Tiny Dungeon](https://kenney.nl/assets/tiny-dungeon) and [RPG Audio](https://kenney.nl/assets/rpg-audio).