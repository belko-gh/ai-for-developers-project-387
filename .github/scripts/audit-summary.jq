include "audit-markdown";

(if $mode == "demo" then "### Учебный аудит npm\n" else "### Аудит npm\n" end),
(.summary | literal_lines)
