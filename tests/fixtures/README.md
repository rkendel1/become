`data-1.0/` is a phone's FeltDB folder and `backup-1.0.json` its backup archive, both written by BECOME 1.0's own
code (`278ae9f`, `shared/store.ts` over `shared/feltdb-state.ts`), never by hand. `tests/upgrade.test.ts` opens them with
the current code. Do not regenerate them with newer code: their value is that 1.0 wrote them.
