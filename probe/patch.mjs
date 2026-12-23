import { readFileSync, writeFileSync } from "node:fs";
const f = "native/screens/identity.tsx"; let t = readFileSync(f, "utf8");
const swap = (a, b) => { if (!t.includes(a)) throw new Error(a); t = t.replace(a, b); };
swap('import { useState } from "react";', 'import { useRef, useState } from "react";\nlet mounts = 0;');
swap("const step = STEPS[at]!", "const seen = useRef<string[]>([]), me = useRef(0); if (!me.current) me.current = ++mounts;\n  const step = STEPS[at]!");
swap("onChangeText={(name) => change({ name })}", "onChangeText={(name) => { seen.current.push(name); change({ name }); }}");
swap('<Text size="title">{step.title}</Text>', '<Text testID="probe" size="small">{`${JSON.stringify(draft.name)} mount ${me.current} of ${mounts} events ${seen.current.length}: ${seen.current.slice(0, 3).join("|")}...${seen.current.slice(-3).join("|")}`}</Text><Text size="title">{step.title}</Text>');
writeFileSync(f, t);
