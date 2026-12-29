# Tesla Model Y alert

Get a phone alert when a Tesla Model Y you want, at a price you set, is available near you.

Tesla's Model Y order page has a button called **Similar Designs Available Sooner**. It lists real
cars at nearby stores. Some are "Available Today", and some arrive in about 1 to 3 weeks. Good ones
can be gone in minutes. This script checks that list about every 5 minutes and alerts your phone
when a car matches your settings.

## Easiest way: give it to your AI agent

Paste this to an AI agent that can run things on your computer, such as Claude Code or Codex. Change
the price, the area and the rest to what you want:

> Set up https://github.com/hugotomita1201/tesla-model-y-alert on this computer and follow its
> AGENTS.md. I want a Model Y under $45,000 near Los Angeles, available today or within 3 weeks. Not
> the Model Y L.

The agent does the setup. You install the free [ntfy](https://ntfy.sh/) app on your phone and tell the
agent when the test alert arrives. Later, just tell it what to change: "make it 50k", "only Performance",
"turn it off".

To do it yourself instead, follow the steps below.

## What you need

- A computer that stays on, awake and online
- [Google Chrome](https://www.google.com/chrome/)
- [Node.js](https://nodejs.org/) 18 or newer
- The free [ntfy](https://ntfy.sh/) app on your phone

It was built and tested on Windows. Mac and Linux should work but are not tested.

## Set it up yourself

1. Download this project (green **Code** button, then **Download ZIP**) and unzip it.
2. Open a terminal in that folder and run:

   ```
   npm install
   ```

3. Copy `config.example.json` and name the copy `config.json`.
4. Open `config.json` and change the settings (see below).
5. In the ntfy app, tap **+** and subscribe to the same name you put in `ntfyTopic`.
6. Send yourself a test alert:

   ```
   npm run test-alert
   ```

7. Start it:

   ```
   npm start
   ```

A Chrome window opens off-screen. You may see its icon in the taskbar. Leave it open.
To stop, press **Ctrl+C** in the terminal.

## Settings

Everything is in `config.json`. Restart the script after you change it.

| Setting | What it does | Example |
|---|---|---|
| `ntfyTopic` | The private name your alerts are sent to. Anyone who knows it can read them, so make it long and random. | `"my-tesla-k3v9x2m7q"` |
| `maxPrice` | The most you want to pay, in dollars. Use `0` for any price. | `45000` |
| `includeOnTheWay` | `true` also alerts for cars arriving in about 1 to 3 weeks. `false` alerts only for "Available Today". | `true` |
| `onlyTrims` | Alert only if the version name contains one of these. Leave it empty for all versions. | `["Premium"]` |
| `skipTrims` | Never alert if the version name contains one of these. | `["Model Y L", "Performance"]` |
| `lat`, `lng` | Where to look. In Google Maps, right-click your area and copy the two numbers. | `34.0537`, `-118.2428` |
| `region` | Your state, two letters. | `"CA"` |
| `zip` | Your ZIP code. Only used in messages. The search uses `lat` and `lng`. | `"90012"` |
| `checkEveryMinutes` | Minutes between checks. The lowest is 5. | `5` |
| `chromePath` | Only needed if Chrome is not in its normal place. | |

Version names seen in December 2026: `All-Wheel Drive`, `Model Y Rear-Wheel Drive`,
`Premium Rear-Wheel Drive`, `Premium All-Wheel Drive`, `Performance All-Wheel Drive`,
`Model Y L Premium All-Wheel Drive`.

### Examples

Any Model Y up to $45,000, except the longer Model Y L:

```json
"maxPrice": 45000,
"includeOnTheWay": true,
"onlyTrims": [],
"skipTrims": ["Model Y L"]
```

Only a Performance I can pick up today, at any price:

```json
"maxPrice": 0,
"includeOnTheWay": false,
"onlyTrims": ["Performance"],
"skipTrims": []
```

## When an alert comes

Tesla gives these cars no web address of their own, so the alert opens the order page. There, tap
**Similar Designs Available Sooner**, pick the car, then **Select Design**. The script never orders
anything.

You get one alert per car. If a car leaves the list and comes back, you get a new one.

## Other commands

- `npm run check` checks one time and prints what it would send, without alerting your phone.
- On Windows, `run-hidden.vbs` runs the script with no terminal window. To start it at sign-in,
  press **Win+R**, type `shell:startup`, and put a shortcut to that file there. To stop it, end
  `wscript.exe` first and then `node.exe` in Task Manager.

The script writes `watch.log` (what it did) and `history.jsonl` (every car it saw) in its folder.

## Good to know

- **"Access Denied" in the log:** Tesla sometimes refuses a check. The script tries again at the next
  one. If it fails for over an hour, it alerts you.
- **It can stop working at any time.** It reads Tesla's website, and Tesla can change that.
- This is an unofficial personal project, not connected with Tesla. Check Tesla's website terms
  before you use it, and keep the checks slow.
- Tested only in the United States, for the Model Y.
