# Slop-to-simple substitutions

This table is an anti-slop map, not part of the ASD dictionary. It maps the words AI-generated docs overuse to plain replacements. If the word carries no fact, delete it instead of replacing it.

| Slop | Write instead |
|---|---|
| leverage, utilize | use |
| in order to | to |
| prior to | before |
| ensure | make sure that |
| it is worth noting that | (delete) |
| it's important to, crucially | (delete, state the fact) |
| simply, just, easily, seamlessly, effortlessly | (delete) |
| robust, powerful, comprehensive, performant | (delete, or give the measurable property) |
| functionality | function, feature |
| enables you to, allows you to | you can |
| is designed to, aims to | (delete, say what it does) |
| facilitate | help, make possible |
| dive into, delve into | read, examine |
| when it comes to | for |
| in the event that | if |
| due to the fact that | because |
| as needed, as necessary | (state the condition) |
| and/or | Pick one, or write "X, or Y, or both" |
| e.g. / i.e. / etc. | for example / that is / (name the items) |
| gracefully handles | (say what it does: "retries three times, then stops") |
| out of the box | by default |
| under the hood | internally |
| blazingly fast, state-of-the-art | fast (give the number) / (delete) |
| streamline | make simpler, make faster |
| plethora, myriad | many |
| addresses the issue, tackles | corrects the fault, removes the error |
| it's not just X, it's Y | (say what it is, one fact per sentence) |
| at the end of the day | (delete) |
| going forward | (delete) |
| in today's fast-paced world | (delete, start with the fact) |
| on the fly | during operation, immediately |

## Pattern replacements, not just words

| Slop pattern | Fix |
|---|---|
| "It's not just X, it's Y" / "not X, but Y" | One declarative sentence per fact. "It's a compiler. It also checks style." |
| Rule-of-three adjective stacks ("fast, reliable, and secure") | Keep the adjective that carries a fact, delete the rest, or give numbers: "loads in 180 ms" |
| Em-dash clause splicing (several per paragraph) | Split at the dash. Each clause becomes its own sentence within the 20/25-word limit |
| Rhetorical questions in docs ("What if your data grows?") | Delete the question, state the fact or the instruction |
| "In conclusion" / recap final paragraphs | End when the information ends |
| Hedging stacks ("may possibly, in some cases, perhaps") | State the condition or the fact. "can" if real possibility exists |
