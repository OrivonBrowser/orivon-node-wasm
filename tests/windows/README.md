# Names on Windows and macOS

A project for Node.js that says PASS or FAIL for each thing Linux does with names that differ by case and the disks of Windows and macOS do not
(`names-check/check.cjs`). On the computer to be tested:

```
npm install
npx orivon-sdk build
```

with `orivon-sdk` and this plugin installed as its README says, then the site is opened in Orivon twice: the second visit checks what the first left.
The page shows the lines, and `ALL PASS` last. `npm install` has to run there too: the commands npm writes on Windows are one of the checks.

`ONCE=1 npm start`, twice, on Linux shows that the lines are what Linux does.
