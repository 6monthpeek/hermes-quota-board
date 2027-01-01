# Quota Board

What is left of every AI account [Hermes](https://hermes-agent.nousresearch.com) knows, in a pane at the side of Hermes Desktop: each account on its own, with its windows, how much of them is left and when they start over.

![The pane in dark and light, with sample accounts](docs/pane.png)

- **Every account of a provider**, not only the one in use. Three ChatGPT accounts in the credential pool are three cards.
- **What Hermes reports, and nothing else.** A provider without a quota is named at the bottom. No made-up bars.
- **Not started yet** is told apart from *full*: some five-hour windows only begin with the first request.
- English and Turkish, light and dark, any theme.

## On the desktop, too

The same numbers can be seen outside of Hermes. The plugin keeps them in a small file in its own folder, and [Sixmonthpeek Desktop](https://github.com/6monthpeek/sixmonthpeek-desktop), a bar and dock for Windows 11, shows them in its panel of agents.

![Usage limits in the panel of Sixmonthpeek Desktop, with sample accounts](docs/desktop-bar.png)

Any other program may read it. It is `usage-limits.json` in `plugin-files/data/quota-board` of the app data of Hermes Desktop (`%APPDATA%\Hermes` on Windows):

```json
{
  "format": "usage-limits",
  "version": 1,
  "at": 1798821363,
  "accounts": [
    {
      "provider": "openai-codex",
      "name": "Codex",
      "account": "Work",
      "windows": [{ "minutes": 300, "used": 64, "resets": 1798825000 }]
    }
  ]
}
```

`used` is of a hundred, the times are seconds since 1970, and `resets` is 0 when nobody knows. `at` is renewed about every five minutes while Hermes runs, so an old one means that Hermes is closed.

## Install

From the marketplace in Hermes Desktop: *Capabilities, Plugins*, search for **Quota Board**. Or straight from here:

```
hermes plugins install 6monthpeek/hermes-quota-board --enable
```

It needs Hermes 1.1.2 or newer.

## What it does, and what it does not

- It calls `model.options` of your own Hermes gateway, the call behind the model picker: every minute while the pane is open, and every five minutes for the file. This can make Hermes ask your providers for their usage, as the model picker does.
- It writes one file, in its own folder. In it are names of providers, percentages, lengths and times. An account is named by its label, or by a number where the label is an address. The switch in *Settings, Plugins, Quota Board* stops that and empties the file.
- It reads no credentials and no other files, talks to no other server, runs no commands, has no telemetry and does not update itself.

## Tests

```
node --test tests/plugin.test.mjs
hermes plugins validate .
```

## License

MIT. The logos are from [lobe-icons](https://github.com/lobehub/lobe-icons) (MIT, see `licenses/`) and belong to their owners. This is a community plugin and is not made by Nous Research or by any of the providers.
