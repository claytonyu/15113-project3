GPT-6.2 Sol High

I would like the user to be able to input custom flashcards. There should be a separate ui page for this on the website - make the UI less polished since it will be rewritten, but I want you to generate the mechanism to allow the user to import a file to be saved on the browser. The simpler, the better.

tsv would be great because each question can be a row. It would prevent questions from containing tabs - is that a horrible downside?
json is great because it's standard and works with almost anything. Would it be too space-inefficient though?

What other alternatives are there?
---

Use tsv, but support expansion to ai-gen questions. in specific, the tsv should be able to differentiate what type of question it is from the row.

---

There should be a new ui page where users can import, edit, delete, create questions within sets, and CRUD sets as well. The idea is that any combination of sets can be selected or deselected on this page. When you go back to the main game page, those will be the questions you run with.
The player must select at least one set, but can select up to all of the ones they have.
Is there an issue with this?

---

Would this cause a bug if you edited the ids during pause? since the ids would shift.

---

The user has no access to these IDs, right?

---