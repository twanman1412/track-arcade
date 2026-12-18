# Track Arcade

A music party game for Spotify playlists: players take turns guessing when each song came out, by the rules of the **Game mode** the host chose.

## Language

**Room**:
One game session that players join with its room code, from the lobby until the game ends.
_Avoid_: Game, lobby, session

**Host**:
The device that created a **Room** and controls it: it changes the **Game settings**, starts the game and removes **Players**.
_Avoid_: Admin, owner, TV

**Player**:
A person seated in a **Room** under a nickname, taking turns to guess.
_Avoid_: User, guest, participant

**Remove**:
To take a **Player** out of a **Room**, with their score. It happens when the **Host** removes them, when they leave, or when they stay disconnected too long. A removed player may join again as a new **Player**.
_Avoid_: Kick, ban

### Game settings

**Game settings**:
The values the **Host** chooses for the next game of a **Room**: its **Game mode**, the **Target score** every mode has, and any values of that mode alone.
_Avoid_: Game rules, options, config (the rules of a game mode are fixed)

**Target score**:
The number of points a **Player** needs to win.
_Avoid_: Points to win, goal, max score

**Comparison year**:
In **Higher or Lower**, the year on screen that the current song's release year is guessed against. It starts at the **Starting song**'s year, and after each guess it becomes the release year of that song.
_Avoid_: Target year, reference year, starting year (a setting that no longer exists)

### Game modes

**Game mode**:
The set of rules a game of a **Room** is played by. The **Host** chooses one for each game; its rules are fixed.
_Avoid_: Play mode (how the devices are arranged), game type, variant

**Guess**:
A **Player**'s answer on their turn: _before_ or _after_ in **Higher or Lower**, a **Gap** in **Timeline**.
_Avoid_: Answer, move, placement

**Higher or Lower**:
The **Game mode** in which a **Player** guesses whether the current song came out before or after the **Comparison year**.
_Avoid_: Higher-lower, before-or-after, classic mode

**Timeline**:
The **Game mode** in which the **Players** take turns placing the current song in the **Row**.
_Avoid_: Chronology, timeline mode; the **Row** (the line of songs itself)

**Row**:
In **Timeline**, the songs placed so far, face up and in release order. All **Players** build the same **Row**.
_Avoid_: Timeline (the game mode), line, chain

**Starting song**:
The face-up song every game begins with, whatever its **Game mode**. It is drawn from the playlist, plays on the big screen in the lobby, and is never played as a turn. In **Timeline** it is the first song of the **Row**; in **Higher or Lower** its year is the first **Comparison year**.
_Avoid_: Starting card, anchor, seed song, lobby song, lobby music (the music is the Starting song playing)

**Gap**:
A place in the **Row** where a song can go: before the first song, between two neighbouring songs, or after the last.
_Avoid_: Slot, position, spot

### Play modes

**Play mode**:
How the players and devices of a **Room** are arranged; every **Room** has exactly one.
_Avoid_: Game mode (a game mode is a set of rules, e.g. higher-or-lower)

**Shared-screen mode**:
A **Play mode** in which one big screen shows the game and plays the music, and players use their phones as controllers.
_Avoid_: Party Play, party mode, couch mode, room mode

**Remote mode**:
A **Play mode** in which every player's own device is enough to play: it plays the music and shows the whole game.
_Avoid_: Remote Play, online mode
