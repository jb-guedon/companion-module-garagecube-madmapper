## GarageCube MadMapper

Controls [MadMapper](https://madmapper.com) **5, 6.1 and 6.2** over OSC. Live state (levels, freezes, surfaces, fixtures, modules, active bank…) is read through MadMapper's **OSC Query** server, which also fills the lists of media, surfaces, fixtures, modules, cues and parameters.

### Setup

1. In MadMapper, open **Preferences > OSC**: note the **Input Port** (usually **8010**) and keep **Enable Bonjour Discovery** checked.
2. In Companion, add the connection and either pick MadMapper in the **Bonjour** list, or type the IP address of the computer running MadMapper (`127.0.0.1` on the same computer).
3. **MadMapper version**: 5, 6.1 or 6.2. It decides which actions, feedbacks, variables and presets are offered.
4. With an IP address, type the ports: **OSC input port** = MadMapper's Input Port (8010), **OSC Query port** = the same number. With Bonjour there is nothing to type: both come from the MadMapper you picked.

The connection turns green once OSC Query answers. If it stays red, commands are still sent, but lists, feedbacks and variables won't update. On a Mac, `lsof -nP -iTCP -sTCP:LISTEN | grep -i mad` shows the ports MadMapper listens on.

If the version in the settings is not the one that runs, the connection shows a warning that names the right one. The same goes for the OSC input port, when MadMapper receives OSC on another port than the one commands are sent to.

**The connection is green but no command works?** MadMapper can stop receiving OSC after its Input Port is changed while it runs: a helper program it started earlier (`FreetypePolylines`) keeps the old port, and swallows the messages if you come back to it. Quit MadMapper and open it again, without changing the port afterwards. On a Mac, `lsof -nP -iUDP:8010` (your port) must show only MadMapper, or MadMapper and its helper with the same `DEVICE`.

#### Changing the MadMapper version

The versions do not have the same features, so buttons that use something only the previous version had (marked in the tables below) stop working when you change the version; they work again when you change it back. Everything else keeps working, with these limits:

- **Banks are identified by name**, and names may differ: `Bank-1` in 5 and 6.1, often `Grid-1` in 6.2. A 6.1 project opened in 6.2 keeps `Bank-1`, and its conductor becomes `Bank-1_Conductor`: conductor buttons made for `Bank-1` follow.
- _Cues: navigate_ has different commands in 5 and in 6.

#### Coming from the "MadMapper 5" or "MadMapper 6" module

This module replaces both. The version is read from MadMapper at the first connection, then saved: start MadMapper before you check your buttons. Bank numbers become bank names (`3` becomes `Bank-3`).

#### Options

- **Edition**: _Light_ (the default) keeps a reduced set of actions and feedbacks (master level and colour, movie playback / position / audio level, surfaces, fixtures, cues, banks, scenes, columns or tasks, stop all, auto play, conductor transport / loop / markers, timeline editor transport, fullscreen, preview text, custom OSC). _Full_ offers everything. Buttons that use something outside the light set stop working when you switch from Full to Light; they work again when you switch back.
- **Listen for OSC feedback on port**: optional, to receive the values MadMapper sends back.

### Actions

A version in brackets means the action exists only there; all the others behave the same way in every version.

| Topic                      | Actions                                                                                                                                                                                            |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Master                     | Levels (master, video, audio, DMX, laser, audio input gain), engine speed, freezes, test pattern, info and cursors on outputs, video / laser / cursor colour, DMX colour (5)                       |
| BPM                        | Set / adjust tempo, tap, resync, Ableton Link                                                                                                                                                      |
| Media                      | Select (by name, index, next / previous), next / previous of a type, select / assign / assign to all surfaces / restart, add / remove a file                                                       |
| Movies and image sequences | Play, play backward, pause, play / pause toggle, restart, previous / next frame, looping mode, play speed, jump to a position (%), audio on / off and level                                        |
| Modules                    | Select, activate / deactivate                                                                                                                                                                      |
| Surfaces                   | Show / hide, opacity, colour, blend mode, FX, position / size / rotation, flip, select. Surfaces inside a group are listed as `Group-1 / Quad-1`, and the group itself can be used too             |
| Fixtures                   | Luminosity, on / off, colour, select — for a single DMX fixture or a whole group                                                                                                                   |
| Outputs                    | Video output settings (enable, test pattern, NDI, Syphon / Spout, loopback, desktop window), laser output settings, save a snapshot / ILDA frame, enable DMX outputs and buffers (6)               |
| Cues                       | Select bank, play a cue (grid position, current column, or name), play a scene, start a column (number, next, previous), navigate, auto play (5), fade time / position / loop points of a cell (6) |
| Tasks (6.2)                | What 6.1 calls a column is a task in 6.2: GO, start a task by name, stop all in a bank or everywhere                                                                                               |
| Conductor (6)              | Transport (play, pause, toggle, stop, from start, markers), loop, position / speed / loop points, go to a marker. In 6.1 every bank has a conductor; in 6.2 conductors are banks of their own      |
| Timeline editor (6)        | Play, pause, stop, record, loop, frame and marker navigation                                                                                                                                       |
| Application                | Fullscreen, preview text, MadLight recorder, preview group (5), preview mode (6)                                                                                                                   |
| Generic                    | Any parameter (every writable parameter outside the cue grid), custom OSC message, refresh project                                                                                                 |

All lists are read from the open project and refreshed every few seconds, or right away with _Refresh project_. You can always type a name by hand or use variables. To find the address of any other parameter, right-click it in MadMapper and choose **Copy OSC address**.

### Feedbacks

Freeze / test pattern active, Ableton Link, media selected, movie playing / paused, **movie time** (time left, played or total, as mm:ss on the button, red under a chosen number of seconds), module active, surface visible, fixture or group on, output setting on, bank active, **cue playing**, **scene playing**, **a cue of the column playing**, any parameter compared to a value, any parameter value, MadMapper reachable, auto play and preview group (5), conductor playing / paused / stopped, loop and speed (6).

**Which cue is playing**: MadMapper 5 does not report it. MadMapper 6 has a place for it, but versions 6.1.8 and 6.2.2 were seen to leave it empty while cues play. So the "playing" feedbacks, `…_last_cue` and `…_playing_cues` follow the last cue, scene or column started **from Companion**; a cue started with the mouse, by a timeline, or with _next_ / _previous_ / _GO_ is not seen. As soon as MadMapper 6 reports a playing cue, the module uses that instead.

The conductor state is the last command sent, as MadMapper does not report it.

### Variables

Master levels (%), `engine_speed`, `bpm`, `ableton_link`, freezes, `test_pattern`, `selected_media`, `media_count`, `active_bank`, for each movie (up to 16) `movie_…_total` / `_elapsed` / `_remaining` as mm:ss, for each bank `bank_…_last_cue`, and for each module, surface and fixture (up to 64 each) `module_…_active`, `surface_…_visible` / `_opacity`, `fixture_…_on` / `_luminosity`. Per bank too: `bank_…_auto_play` (5), `bank_…_playing_cues` (6), and for a bank with a conductor `bank_…_state` / `_position` / `_speed` / `_loop` (6).

`Bank-1` gives `bank_1_…`, `Grid-1` gives `bank_grid_1_…`. Plus `osc_query_connected` and `last_sent`.

### Presets

Master, conductor transport (6), the cue grid of the first bank (cues by position, scene of each column, current column, columns or tasks, navigation, banks), one button per cue of the project in its MadMapper colour, surfaces, fixture groups and fixtures, modules, video outputs, media (with one time-left button per movie), connection status.

### Notes

- Sending a predefined address bypasses the input range, output range and filtering set in MadMapper's Controls dialog.
- With more than 32 fixtures and groups, their state is read every few seconds instead of at every poll.
- A cue or a timeline that plays can rewrite, right after, a value you have just set on a surface.
- Snapshots and ILDA frames are saved by MadMapper: in `Documents/MadMapper` (5) or in the folder of the project (6).
- Shutdown, restart and quit commands are deliberately not offered as actions.

### Credits

The MadMapper 6.2 cue addresses, banks by name with their migration, and surfaces inside groups come from the work of [askz](https://github.com/askz), who proposed them for the former MadMapper 6 module.
