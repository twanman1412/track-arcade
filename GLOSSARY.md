# Track Arcade

A music party game for Spotify playlists: players guess whether each song came out before or after the year on screen.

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
The values the **Host** chooses for the next game of a **Room**: the **Target score** and the **Starting year**.
_Avoid_: Game rules, options, config (the rules of a game mode are fixed)

**Target score**:
The number of points a **Player** needs to win.
_Avoid_: Points to win, goal, max score

**Starting year**:
The **Comparison year** shown for the first song of a game.
_Avoid_: Start comparison year, initial year

**Comparison year**:
The year on screen that the current song's release year is guessed against; after each guess it becomes the release year of that song.
_Avoid_: Target year, reference year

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
