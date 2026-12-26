# companion-module-garagecube-madmapper

[Bitfocus Companion](https://bitfocus.io/companion) module for [MadMapper](https://madmapper.com) 5, 6.1 and 6.2 (GarageCube). It replaces the former `garagecube-madmapper5` and `garagecube-madmapper6` modules.

- The **MadMapper version** is chosen in the connection settings. Actions, feedbacks, variables and presets are rebuilt for that version.
- Commands are sent over OSC, using MadMapper's predefined addresses.
- Live state and lists are read through MadMapper's OSC Query server, on the same port as the OSC input (checked with 5.7.1, 6.1.8 and 6.2.2; announced via Bonjour as `_oscjson._tcp`). Only the branches the module needs are read.
- **Light** (default) or **Full** edition: Light keeps a reduced set of actions, feedbacks and presets.
- Optional: values sent back by MadMapper over OSC can be received on a local UDP port.

See [companion/HELP.md](./companion/HELP.md) for the user documentation.

Requires Companion 5.0 or later (module API 2.1, Node 26).

## Development

```sh
yarn install
yarn dev        # tsc in watch mode
yarn lint
yarn package    # builds garagecube-madmapper-x.y.z.tgz, importable in Companion > Modules
```

To load the module from source, point Companion's _Developer modules path_ (in the launcher settings) at the folder that contains this repository, then run `yarn dev`.

### Layout

What differs between the versions is in one place, `src/dialects.ts`: one `Dialect` per version, holding its addresses and what it can do. 6.2 is 6.1 with another cue section. The rest of the code asks `self.dialect` and never tests the version by itself, apart from a few parameter names in `src/common/extra.ts`.

| File                                                           | Role                                                                                                          |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `src/dialects.ts`                                              | Addresses and features of MadMapper 5, 6.1 and 6.2                                                            |
| `src/common/`                                                  | Actions, feedbacks, variables and presets every version has; OSC, OSC Query, configuration                    |
| `src/actions.ts`, `feedbacks.ts`, `variables.ts`, `presets.ts` | The common definitions plus the ones only some versions have                                                  |
| `src/conductor.ts`                                             | Conductor and timeline editor commands (6)                                                                    |
| `src/structure.ts`                                             | Which branches are read, and what is learnt from the project (media, surfaces, fixtures, banks, cues, tasks…) |
| `src/cues.ts`                                                  | Which cue is playing: reported by MadMapper, else the last one started from Companion                         |
| `src/main.ts`                                                  | Instance: OSC sending, OSC Query polling, version detection, feedback listener                                |
| `src/upgrades.ts`, `src/legacy/`                               | Migration of buttons, including those of the two former modules                                               |

### Migration from the former modules

Both modules had two upgrade scripts, so a connection arrives here with the third one still to run: it turns bank numbers into names. Companion upgrades the configuration without telling which module it comes from, so the version is not guessed: the module looks at where MadMapper keeps its cues (`/cues`, `/timelines` or `/show`) and saves the answer.

## Credits

The 6.2 cue layout, banks by name and their migration, separate conductor banks ([#2](https://github.com/jb-guedon/companion-module-garagecube-madmapper6/pull/2)) and surfaces inside groups ([#3](https://github.com/jb-guedon/companion-module-garagecube-madmapper6/pull/3)) are ideas of [askz](https://github.com/askz), first written for the MadMapper 6 module.
