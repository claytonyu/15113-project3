import pymupdf

doc = pymupdf.open("Session 37 F26_student.pdf")
md = doc.to_markdown()
# Pass directly to your LLM or vector store
print(md)