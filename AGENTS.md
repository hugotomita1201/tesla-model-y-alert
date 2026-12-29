# Instructions for the AI agent

A person gave you this project so they get a phone alert when a Tesla Model Y they want is available
near them. Set it up, prove it works, and keep it running. They may not be technical: do the work
yourself, and ask only what you cannot find out.

## 1. Find out what they want

Use what they already told you. Ask for the rest in one short message:

- **Highest price?** Goes in `maxPrice`, in dollars, as a plain number. "45k" is `45000`. Any price is `0`.
- **Where?** A city or ZIP code. You work out `lat`, `lng`, `region` (two-letter state) and `zip`.
- **Only cars available today, or also cars 1 to 3 weeks away?** `includeOnTheWay` is `false` or `true`.
- **Any versions they want or do not want?** `onlyTrims` and `skipTrims`. Each entry matches part of the
  version name, and `skipTrims` wins. `"Premium"` also matches `Model Y L Premium All-Wheel Drive`, so
  skip `"Model Y L"` if they do not want that one.

README.md has the full settings table and the version names. The base cars have no word of their own:
for base only, leave `onlyTrims` empty and skip `"Premium"`, `"Performance"` and `"Model Y L"`.

## 2. Set it up

1. Check for Node.js 18 or newer and Google Chrome. Ask before you install either one.
2. Run `npm install`.
3. Copy `config.example.json` to `config.json` and fill it in. Make `ntfyTopic` long and random: anyone
   who knows it can read the alerts. If Chrome is somewhere unusual, set `chromePath`.
4. Tell the person to install the ntfy app, tap **+**, and subscribe to that exact `ntfyTopic`.

## 3. Prove it works

1. Run `npm run test-alert`, then ask the person if it reached their phone. Do not go on until it did.
2. Run `npm run check`. It checks one time and prints what it would send. `check ok` means it works.
   - `0 similar cars` is normal. The list is often empty. To see cars, try `maxPrice` `0` for one check,
     then put their price back.
   - `Access Denied` happens sometimes. Wait at least 5 minutes, then try again.

## 4. Keep it running

- Start it with `npm start`, or on Windows with `run-hidden.vbs`, which has no window and restarts the
  script if it crashes.
- **Start it outside your own session.** A process that belongs to your terminal can stop when your
  session ends, and nobody would notice.
- Offer to start it at sign-in. On Windows, put a shortcut to `run-hidden.vbs` in the Startup folder
  (`shell:startup`).
- Then read `watch.log` and make sure a new `check ok` line appears.
- Tell the person: it works only while the computer is on, awake and online. An off-screen Chrome window
  must stay open. Good cars can go in minutes, so they should open an alert right away.

## When they ask for a change

- **New price, area or version:** edit `config.json` and restart the script. It reads the settings only at
  the start. `run-hidden.vbs` starts the script again about a minute after you end its `node` process.
- **"Is it running?"** Look for the process, and check the time of the last line in `watch.log`.
- **"What has it seen?"** `history.jsonl` has one line per check, with every car, price and store.
- **"Turn it off":** end `wscript` first if you used `run-hidden.vbs`, or it starts the script again. Then
  end the script's `node` process and the Chrome that uses this folder's `chrome-profile`. Remove the
  sign-in shortcut. Never close the person's own Chrome.
- **A rule the settings cannot express:** change `wanted()` in `watch.mjs`. It decides which cars alert.

## Limits

- Never order a car or enter payment details. The script only reads the list, and the person buys.
- Keep checks 5 minutes apart or slower, and run only one copy.
- This reads Tesla's website and is not an official Tesla tool. Tell the person to check Tesla's terms.
- If checks keep failing for hours, Tesla may have changed its page. Tell the person plainly. The request
  and the order page address are in `watch.mjs`.
- Never commit or share `config.json`. It holds the private alert name and the person's area.
