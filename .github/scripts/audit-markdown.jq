# Отступ на каждой строке создаёт блок кода без Markdown и автоссылок.
def literal_lines:
  gsub("\r\n?"; "\n") | split("\n")[] | "    " + .;
