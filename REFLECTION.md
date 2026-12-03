# Reflection
**1. Describe your process. At a high level, how did you go about creating this project?**

I started by first brainstorming possible projects, then filling in details of the game I wanted into a template SPEC.md. After SPEC tweaking, I used the same process for building the project and fleshing it out. Lastly, I did the same thing for bug fixing and iterating: come up with changes for things I don't want, and tell the agent to change it, until I was satisfied.

**2. What AI tools and strategies did you use? What models did you choose, and were you using them in a browser chat, in something like Cursor, in the command line, etc? Did you use an agentic process like in HW10, or something else?**

I mostly used a code editor-paired agent (akin to GitHub Copilot), typically using Claude Opus or GPT Terra/Sol. 

Strategies:
- Skills! I used the `write-good-code` and `spec-check` skills from HW8, and asked the agent to use the `find-skills` skill when I had to do front-end design.
- At every stage of the process, I always ask agents to "ask me any design questions" or "find gaping holes." (This is probably why it asks me 25 questions :( at once)
- I typically open a completely new chat for code review to get a "fresh" set of eyes on it.
- One thing I did differently this time was experiment with parallelizing work by running separate chats at the same time for compartmentalized parts.

**3. Why did you make the choices above?**

I usually use a code editor because I like looking at the code and files created. I do occasionally use CLI tools, but find that terminal output is hard to scroll through.

I picked up the above strategies mainly through hearing about it from other people and from past homeworks. Ex: opening new chats was something I did because after the context window gets cluttered, token usage goes up.

**4. Where did AI get it wrong? Describe at least one time a tool was confidently incorrect, proposed something that couldn't work, or introduced a bug it then couldn't find, and what you did about it. Or, at the very least, tell us about something it did that you disagreed with and changed. These observations are what we use to build the class's shared best practices, so be specific.**

Claude, during this, was trying to launch headless Chrome and was failing, burning many tokens and even closing my own Chrome instance. Even worse, it tried to turn off a Chrome security feature without asking in order to try to get connected to a locally hosted server. In response, I added rule to Kiro's memory to only do this kind of work with my approval, and make sure that it used a separate test browser.

Another time it did something I disagreed with was the level generation. Although I said to make "1-2 main paths" for the user to traverse, this redundant path at the top of the image below wasn't what I was going for. This was one item during the iteration steps that I fixed.

![Screenshot of old level design, with a redundant path](readme_screenshots/screenshot_olddesign.png)

**5. What changed from your pre-113 approach? Compare your approach to how you might have approached the project before 15-113. What has changed, if anything? Do you feel more or less well-equipped to create projects like this within a reasonable time frame?**

I feel more equipped to create large projects like these. The biggest things that have changed since before 113 is my use of addons/features. For example, skill files have already been crafted by many professionals online, and I now see the power that comes with it. I'm also excited to try subagents and having scheduled tasks, because the biggest hang up now is the speed at which I can respond to the prompts. If work can be done autonomously without a direct push needed, I can see that being a really great use of AI.

**6. What might you do with this project with more time?**

I have many ideas I'm sad that I couldn't implement yet.
1. Generative AI-graded questions. The downside of MCQ and typed-answers is that it's repetitive and shallow. Many courses' content are better suited for direct interaction (and that's why AI tutors have become somewhat helpful). The idea is that the student would have to type in a good explanation, and I would then use an API call to determine the score and any feedback. These questions could also be linked to special events or enemies in the game.

2. Scrape or import to usable questions from course content. The custom question sets for this game have to be in a certain format, and most course slides come in PDF format (which is hard to parse). I think streamlining this process would make the game more practical for students.

3. Fill out the game. Currently, the game IS somewhat boring, with the same enemy types and floor layouts. I want to add in more armor, weapon, and enemy variety (this would change dodge/double hit rates), and a currency & shop system.
