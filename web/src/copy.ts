/** Every word the app says. The final wording is edited here and nowhere else. */
export const DEMO_LINE = "This is a demo league, same assets, same live prices, not real money.";
export const REAL = "Real money";

export const DIVISIONS = ["Premier Division", "Championship", "Division 2", "Division 3", "Division 4"];
export const SHORT = ["Premier", "Championship", "Div 2", "Div 3", "Div 4"];

export const copy = {
  tabs: { matchday: "Matchday", squad: "Squad", table: "Table", following: "Following", me: "Me" },
  more: { status: "Gameweek status", stats: "Statistics", calendar: "Calendar", leagues: "Mini-leagues", divisions: "Divisions", replay: "Season replay", rules: "Rules", proof: "Proof", settings: "Settings" },
  welcome: {
    kicker: "Fantasy football where the players are real assets",
    title: ["Pick five", "Back them for a week.", "Climb the league."], five: ["assets.", "players."],
    lead: "Do you have what it takes to win?",
    play: "Play now", start: "Start playing", divisions: "See the divisions", watch: "Watch a season",
    climb: ["Let the game begin.", "Ascend the five divisions."],
  },
  playersForm: { title: "Players’ form", more: "All statistics" },
  footer: { built: "Built on Stellar", call: "Kick off with us!" },
  signIn: {
    title: "Sign in with a passkey",
    create: "Create a passkey", elsewhere: "My passkey is on another device", connect: (wallet: string) => `Connect ${wallet}`,
    walletLead: "Already have a Stellar wallet?",
    network: (wallet: string) => `${wallet} is set to a different network`, networkOther: (wallet: string) => `Open ${wallet}’s settings, switch it to its test network, then try again.`, networkLead: "Open Varial, tap the menu at the top and choose the one marked here. Then try again.",
  },
  install: {
    title: "Keep it on your home screen", go: "Add to home screen", later: "Not now", settings: "Add to home screen",
    share: "Tap the Share button in Safari’s toolbar", add: "Choose “Add to Home Screen”", done: "Tap “Add”", next: "Continue",
  },
  back: {
    title: (name: string) => `Welcome back, ${name}`, plain: "Welcome back", go: "Sign in", again: "Start a new account",
    lost: "Deleted your passkey? Bring it back from your phone’s password manager, or press Sign in and use your backup. Without either, nobody can open the old account, and that includes us.",
  },
  name: {
    title: "What should the table call you?", field: "Manager name", hint: "3 to 16 letters or numbers", taken: "Somebody has that name.",
    leagueTitle: "Pick your league", clubTitle: "Pick your club",
    clubs: (n: number) => `${n} clubs`, find: "Find a club", noneFound: "No club by that name.", none: "No club", noClub: "I don’t follow a club", otherLeague: "Other leagues",
    readyTitle: "Ready to play", division: "Division 4",
    go: "Continue", open: "Open my vault", working: "Opening your vault", step: (i: number, n: number) => `Step ${i} of ${n}`, back: "Back",
  },
  squad: {
    title: "Your squad", formation: "Formation", first: "Pick your first squad", bench: "Bench", drawer: "All eight assets", lock: "Lock squad", stamp: "Locked", locking: "Locking",
    bought: "Locked. Your five are being bought now.",
    free: "Free transfers", extra: "extra, 4 points each", split: "Share of your money", captain: "Captain", vice: "Vice-captain",
    swap: "Swap", reset: "Undo my changes", chips: "Chips", chipNone: "No chip", total: "of 100%", shared: "Money placed", order: "Swap order", firstFree: "Free this time",
    unlockChip: "Opens in Division 3", saved: "Your squad is saved on this phone",
    swapWith: (code: string) => `Tap an asset to swap with ${code}`, onPitch: "Choose on the pitch", profile: "Full profile", confirm: "Check your transfers", goingOut: "Going out", comingIn: "Coming in", cost: "Points cost", noCost: "None",
  },
  view: {
    title: "View", pitch: "Pitch", list: "List", show: "Show",
    labels: { share: "Share", price: "Price", move: "Price move", form: "Form", started: "Started by" } as Record<"share" | "price" | "move" | "form" | "started", string>,
  },
  guide: {
    title: "Want help with your first squad?",
    auto: "Auto pick", help: "Help me pick", solo: "I’ll pick myself", picked: "Auto pick done. Change anything you like.", chose: (style: string) => `${style} squad picked. Change anything you like.`,
    styles: {
      careful: ["Careful", "Dollars, Treasuries and bills. It moves the least, up and down."],
      balanced: ["Balanced", "Mostly steady, with 30% on Bitcoin as captain."],
      attack: ["Attack", "70% on XLM and Bitcoin. It moves the most, up and down."],
    },
  },
  chips: {
    1: "Your two bench assets score as well, each as if it held 20%.",
    2: "Change the whole five for one gameweek. The old five comes back after it.",
    3: "Your captain counts three times instead of twice.",
    4: "Every transfer this gameweek is free, and the new five stays.",
  } as Record<number, string>,
  matchday: {
    title: "Matchday", live: "Live points", last: "Last gameweek", next: "Next deadline", place: "Place", open: "Open squad", share: "Share",
    money: "Your squad’s money", empty: "You haven’t picked a squad yet.", emptyGo: "Pick your squad", preseason: "Pre-season",
    waiting: "This gameweek is waiting to move on", move: "Move the gameweek on", sealed: "Locked and waiting for the deadline", livePrice: "Live price",
   
  },
  result: { of: (name: string) => `${name}’s points`, later: "Later gameweek", team: "Team of the week", average: "Average", highest: "Highest", stat: "Statistic", value: "Value", move: "Price move", share: "Share of money", cameOn: "Came on for", squadWide: "Whole squad", total: "Total", early: "You joined after this gameweek started, so its points don’t count.", title: "Gameweek result", points: "Points", ret: "Money return", bonus: "Bonuses", clean: "Clean sheet", solid: "Solid defence", red: "Red card", extra: "Extra transfers", proof: "See it on the explorer", next: "Next gameweek", before: "Earlier gameweek", none: "No finished gameweek yet. The first result lands after the next deadline." },
  table: {
    title: "Table", points: "Pts", ret: "Return", played: "Pld", up: "Going up", down: "Going down", house: "Bot", switch: "Switch league", league: "League",
    empty: "Your league is drawn when the season starts.", emptyGo: "See the divisions", liveNote: "Live, before this gameweek is settled",
  },
  divisions: { title: "The five divisions", seats: "seats", all: "All", welcome: "welcome", leagues: (n: number) => (n === 1 ? "One league of 20" : `${n} leagues of 20`), open: "Open to everyone", filled: "taken", you: "You’re here", moves: "Up and down", noMoves: "Nobody has moved yet. The first season ends on 31 January.", soon: "Opens after the first season" },
  offer: {
    title: "You’ve earned a Championship seat", finished: (place: string) => `You finished ${place}. The seat is yours if you want it.`, stay: "Stay in Division 2", go: "Play with real money", past: "These are past results. You can lose money.",
    changes: "What changes", c1: "Your squad is bought with your own money.", c2: "You keep 10% of your followers’ new profit. In Division 2 it’s 5%, in the Premier Division 20%.",
    slider: "What a season could have done to", best: "Best tenth", middle: "Middle", worst: "Worst tenth", behind: "If followers put this behind you and the squad gains 2.5%, your cut is", replay: "Replay",
  },
  seasonEnd: { title: "Season over", none: "No season has finished yet. The first one ends on 31 January.", see: "See how it ended", later: "You’re playing on in Division 2.", up: "You’re going up", down: "You’re going down", stay: "You’re staying", go: "Continue", share: "Share" },
  goReal: {
    title: "Play with real money", country: "Where do you live?", choose: "Choose your country", age: "I’m 18 or over.", risk: "I understand I can lose money.",
    limits: "First-season limits", l1: "$500 in one account", l2: "$10 is the smallest amount", l3: "You can sell and withdraw at any time", open: "Open my real account",
    closed: "Real money isn’t open where you are. Divisions 4, 3 and 2 are.", mismatch: "Your connection and your country don’t match, so real money stays closed.",
    noUsdy: "USDY isn’t offered where you live. Its share goes into TESOURO.", soon: "The real-money divisions open after the first season. Your place is kept.",
  },
  addMoney: {
    title: "Add money", cash: "Cash in your vault", test: "Get $1,000 to play with", testLead: "Once a day, free. It goes straight into your vault.",
    wallet: "From a Stellar wallet", address: "To your vault’s address", chain: "From another chain", goesTo: "What’s it for?", toCash: "Just my cash", mySquad: "My squad", plainLead: "Some wallets don’t know this kind of address yet. If yours says it’s wrong, use this one. The money lands in your cash.", arrivedFor: "arrived for", putThere: "Put it there", copy: "Copy address", copied: "Copied",
    chainLead: "Send USDC through Circle’s transfer service, then paste the transaction here and we’ll finish it.", tx: "Transaction", check: "Finish my transfer",
    soon: "Opens with the real-money divisions", claimed: "$1,000 is in your vault.", waiting: "On its way", arrived: "Arrived", failed: "We couldn’t find it",
  },
  me: {
    title: "Me", cash: "Cash", own: "Behind my squad", add: "Add", put: "Fund Squad", withdraw: "Withdraw", take: "Send Assets", takeLead: "Moves the assets themselves to an address you choose, with nothing sold first.", season: "Season", sell: "Sell my squad", sellFrom: "Sell from my squad", beingSold: "Being sold", updateFirst: (tag: string) => `Selling part needs vault ${tag}. Update first`, sellAll: "All", sellGo: (share: string, dollars: string) => `Sell ${share} · $${dollars}`, badTo: "That isn’t a valid Stellar address. Check it and try again.", oursTo: "That’s the league’s own address. Send it to your own wallet instead.", noCash: "Your money is in your squad’s assets. Sell them to turn them into cash, then withdraw. It takes about 10 minutes.", selling: "Being sold now. The cash arrives in about 10 minutes.",
    history: "History", badges: "Badges", noBadges: "No badges yet. Finish a season to earn your first.", trades: "Trades", to: "To address", amount: "Amount", vault: "Your vault",
    privacy: "Privacy mode", hideAll: "Hide all balances", show: "Show balances", noTrades: "No trades yet.", signedOut: "Sign in to see your vault.", signIn: "Sign in",
  },
  badges: {
    season: (n: number) => `Played season ${n}`, first: (d: string, n: number) => `${d} champion, season ${n}`,
    podium: (d: string, n: number) => `${d} top three, season ${n}`, gain: (n: number) => `Up 3% or more, season ${n}`,
  },
  manager: {
    points: "Points by gameweek", leagues: "Leagues",
    title: "Manager", missing: "We couldn’t find that manager.", done: "You’re following. Your money joins the squad in a moment.", cutLead: "It’s only taken from profit above your best so far.",
    real: "Real record", noReal: "No real-money record yet", demo: "Division record", worst: "Worst drop", seasons: "Seasons", own: "Own money", noOwn: "None of their own real money is in this squad",
    follow: "Follow this squad", last: "Last squads", amount: "How much?", mode: "Each week", ask: "Ask me each week", auto: "Copy automatically", floor: "Sell if it falls by", none: "Never",
    approve: "Follow", followers: "Followers", cut: "Their cut of new profit", closed: "Not taking followers right now", full: "This squad is full until the manager adds more of their own",
  },
  following: { title: "Following", empty: "You’re not following anyone yet.", emptyGo: "See this week’s managers", managers: "This week’s managers", copy: "Copy this week", top: "Top up", leave: "Leave", waiting: "New squad to copy", value: "Worth now", putIn: "Put in", leaving: "Being sold", cutPaid: "Cut paid" },
  followers: { title: "My followers", behind: "Money behind you", earned: "Earned", room: "Room left", accept: "Accept followers", empty: "Nobody follows you yet. Managers can be followed from Division 2 up.", noLimit: "No limit in this division" },
  leagues: {
    manage: "Manage this league", rename: "Rename", starts: "Scoring starts", newCode: "New code", removeSome: "Remove managers", doneRemoving: "Done removing", remove: "Remove",
    removed: (name: string) => `${name} was removed. They can rejoin with the code.`,
    fromSeason: (season: number) => (season === 0 ? "From the first gameweek" : `From the start of season ${season}`), fromWeek: (g: number) => `From gameweek ${g}`,
    moved: (up: boolean, by: number) => `${up ? "Up" : "Down"} ${by} since last gameweek`,
    mode: "How it’s scored", classic: "Classic", inviteGo: "Invite", invite: (name: string, code: string, link: string) => `Join my mini-league ${name}. Code ${code}: ${link}`, title: "Mini-leagues", create: "Create a mini-league", name: "League name", join: "Join with a code", code: "Six-letter code", leave: "Leave", club: "Your club’s league", noClub: "Pick a club in Settings to join its league.", empty: "You’re not in a mini-league yet. Create one and share its code.", go: "Create", joinGo: "Join", members: "managers", mine: "Your mini-leagues", codeIs: "Code", missing: "We couldn’t find a league with that code." },
  asset: { weeks: "Gameweek by gameweek", weekMove: "Price move", watch: "Watch", watching: "Watching", position: "Position", what: "What it is", account: "Issuer’s account", base: "Everything trades against it", issuer: "Issued by", freeze: "Who can freeze it", pool: "Pool size", put: "Put in squad", price: "Live price", chart: "Last few days", noChart: "The chart fills in as prices arrive." },
  replay: {
    title: "Season replay", label: "Replay of past seasons", season1: "Season", of: "of", weekly: "Gameweek", pick: "Your squad", watching: "Watching the best house squad of each season", begin: "Play a season", up: "Up to", down: "Down to", stay: "Staying in",
    assumed: "XLM, Bitcoin, the euro, the peso and the real use weekly closing prices from Binance. US Treasuries are assumed to return 3.7% a year, Mexican bills 7% and Brazilian bonds 13%.",
    next: "Play next gameweek", all: "Play out the season", season: "Next season", again: "Start again", mine: "Replay with my squad", watch: "Watch a house squad climb", done: "You’ve won the replay’s top division.",
    top: "That’s all five divisions, on real past prices.", you: "You", short: ["Prem", "Champ", "Div 2", "Div 3", "Div 4"],
   
  },
  mark: { replay: "Replay" },
  stats: {
    form: "Form", formLead: "Average points over the last three gameweeks", total: "Total points", held: "Held by", started: "Started by", captained: "Captained by",
    last: "Last three gameweeks", gw: "GW", bought: "Bought", sold: "Sold", none: "No finished gameweek yet.",
  },
  help: {
    open: "How this screen works", title: "How it works", card: "card", of: "of", next: "Next card", back: "Previous card", rules: "Rules in full",
    mock: {
      share: "20% of your money", deadline: "Sunday 18:00 UTC", now: "Matchday", playing: "Playing now", next: "Squad", changing: "Next week",
      you: "You", friend: "Ada", shareCode: "Share",
    },
    cards: [
      ["Pick five", "Your players are real assets.", [
        "Five starters and two on the bench, from eight real assets.",
        "One keeper starts, and at least one defender.",
        "Split your money between the five, 10% to 40% each.",
      ]],
      ["Prices make points", "When they rise, you score.", [
        "With 20% of your money on it, an asset scores 1 point for each 1% it rises and loses 1 for each 1% it falls. More money on it, more points either way.",
        "Your captain counts twice.",
        "A clean sheet or a solid defence is worth 4. Losing more than 5% of your money costs 10.",
      ]],
      ["Lock by Sunday", "Every week closes at 18:00 UTC.", [
        "Every gameweek locks on Sunday at 18:00 UTC.",
        "Until then your squad is time-locked. Nobody can read it, not even us.",
        "Change it and lock again as often as you like. The last lock before the deadline counts.",
      ]],
      ["This week and next", "One plays, one waits.", [
        "Matchday is the squad you locked at the last deadline. It’s playing now and can’t change.",
        "Squad is next week’s. Change it as much as you like until Sunday’s deadline.",
      ]],
      ["Climb the table", "Top three go up.", [
        "Every league has 20 managers.",
        "The top three go up and the bottom six come down, except in Division 4.",
        "A season is four gameweeks, then a week off. There are five divisions.",
      ]],
      ["Your money", "It stays yours.", [
        "Behind my squad is the money your squad is built from, held as real assets in your own vault.",
        "Only your passkey opens it.",
        "Fund Squad puts cash in. Withdraw and Send Assets take it out.",
      ]],
      ["Play your friends", "Share a code, start a rivalry.", [
        "Start a mini-league and share its six-letter code. Anyone with the code can join.",
        "You can be in ten mini-leagues, with up to 100 managers each.",
        "Follow other managers from their page to keep an eye on them.",
      ]],
    ] as [string, string, string[]][],
  },
  calendar: {
    title: "Calendar", locks: "Locks", next: "Next", last: "Final week",
    week: (season: number, week: number) => `Season ${season}, gameweek ${week}`, rest: (season: number) => `Break week after season ${season}`,
  },
  whatsNew: {
    title: "What’s new", done: "Got it",
    items: [
      ["/squad", "Tap a shirt for its form", "Form, points over the last three gameweeks, how many managers start it, and any news."],
      ["/status", "Gameweek status", "Most bought, sold and captained, the asset of the week and the dream team."],
      ["/stats", "Statistics", "All eight assets in one table you can sort, with a watchlist."],
      ["/history", "Gameweek history", "Your points, rank and transfers, gameweek by gameweek."],
      ["/leagues", "Head-to-head and cups", "Every mini-league now has a head-to-head table and a knockout cup."],
      ["/overall", "Leagues for everyone", "Overall, late starters, first season and a league for each gameweek."],
    ] as [string, string, string][],
  },
  versus: {
    h2h: "Head-to-head", cup: "Cup", manager: "Manager", w: "W", d: "D", l: "L", points: "Pts", rest: "Rest week", bye: "Bye",
    few: "Head-to-head and the cup start once the league has two managers.", final: "Final", semi: "Semi-finals",
    round: (n: number) => `Round ${n}`, won: (name: string) => `${name} won the cup`,
  },
  overall: {
    title: "Leagues for everyone", empty: "Nobody has scored here yet.", open: "Overall, late starters and more",
    you: (place: number, of: number) => `You’re ${place} of ${of}`,
    kinds: {
      overall: "Overall",
      late: "Late starters",
      rookies: "First season",
      gameweek: "Gameweek",
    } as Record<"overall" | "late" | "rookies" | "gameweek", string>,
  },
  gwHistory: {
    title: "Gameweek history", empty: "No gameweeks yet. They appear here once your squad has played.", points: "Points", rank: "Gameweek rank",
    place: "League place", transfers: "Transfers", cost: "Cost", bench: "On bench", chips: "Chips played", noChips: "No chips played yet.",
    moves: "Transfer history", noMoves: "No transfers yet.", open: "Gameweek history",
  },
  statsTable: {
    title: "Statistics", asset: "Asset", price: "Price", move: "This gameweek", day: "24 hours", filter: "Show", all: "All", watch: "Watchlist",
    watchOne: "Watch", noWatch: "Tap the star beside an asset to add it to your watchlist.", flag: "Has news",
  },
  status: {
    title: "Gameweek status", empty: "Nothing to show until the first squads open at a deadline.", earlier: "Earlier gameweek", later: "Later gameweek",
    managers: "Managers", transfers: "Transfers made", average: "Average points", highest: "Highest points", chips: "Chips played",
    who: "What managers did", bought: "Most bought", sold: "Most sold", captained: "Most captained", started: "Most started", nobody: "Nobody yet.",
    star: "Asset of the week", dream: "Dream team",
  },
  news: {
    paused: "Trading is paused, so no asset can be bought.", disputed: "Two price sources disagreed at the deadline, so a bench asset plays instead.",
    missing: "Its live price hasn’t arrived yet.", peg: "It’s more than 2% off its dollar, so new buys of it are paused.",
    noClean: "It’s more than half a cent off its dollar, so it won’t keep a clean sheet right now.",
  },
  rules: {
    title: "Rules",
    parts: [
      ["play", "How to play", ["Pick five starters and two on the bench from eight real assets.", "Split your money between your five: 10% to 40% each.", "Name a captain. Their points count twice.", "Lock your squad before Sunday at 18:00 UTC. You can change it and lock again as often as you like until then. The last lock counts.", "All week, your points move with the real prices of the assets you picked.", "Finish in the top three of your league to go up a division."]],
      ["deadline", "What the game does each week", ["Your locked squad is time-locked, so nobody can read it before the deadline.", "At Sunday 18:00 UTC every squad opens at once, and your vault trades into the split you chose.", "A trade that would lose more than 1%, or 2% for Bitcoin, doesn’t happen.", "Prices come from RedStone, checked against Reflector. If the two disagree, trading stops.", "Last gameweek is scored and every table updates.", "If you don’t lock a new squad, your last one plays again."]],
      ["squad", "Your squad", ["Five starters and two on the bench, picked from eight real assets.", "Goal: USDC and PYUSD. Exactly one starts.", "Defence: USDY and TESOURO. At least one starts.", "Midfield: EURC and CETES. Up front: XLM and SolvBTC. EURC can play in midfield or up front, wherever you put it.", "Put 10%, 20%, 30% or 40% of your money on each starter. It has to add up to 100%.", "Name a captain, whose points count twice, and a vice-captain who steps in if the captain can’t play."]],
      ["scoring", "Points", ["With 20% of your money on it, a starter gains 1 point for every 1% its price rises and loses 1 for every 1% it falls. At 10% that’s half, at 30% one and a half times, at 40% double.", "Your captain’s points are doubled.", "Clean sheet: your keeper ends within half a cent of $1. That’s 4 points.", "Solid defence: you start a defender and none of them falls. That’s 4 points.", "Red card: your squad’s money drops more than 5% in a gameweek. That’s minus 10.", "Example: XLM rises 3% with 30% of your money on it. That’s 3 × 1.5 = 4.5 points, or 9 if it’s your captain."]],
      ["transfers", "Transfers", ["A new asset in your starting five is one transfer. Changing shares, captain or bench is free.", "You get one free transfer each gameweek, and unused ones carry over to the end of the season.", "Each extra transfer costs 4 points. Your first squad of a season is free."]],
      ["chips", "Chips", ["Bench Boost: your two bench assets score too, each as if it held 20%.", "Free Hit: change everything for one gameweek, then get your old five back.", "Triple Captain, from Division 3: your captain counts three times.", "Wildcard, from Division 3: every transfer is free and the new five stays.", "Each can be played once a season, one per gameweek."]],
      ["divisions", "Going up and down", ["A season is four gameweeks, then a week off.", "The top three of every league go up. The bottom six come down, except in Division 4.", "You need to have played three of the four gameweeks to go up.", "If two managers are level on points, the better money return wins, then fewer transfers, then whoever joined first.", "After the first season, the best 15% are offered a Championship seat, the next 25% go to Division 2 and the next 30% to Division 3."]],
      ["money", "Money", ["Your squad is really bought, and it sits in a vault only you can take money out of.", "Divisions 4, 3 and 2 start every season level, with $1,000 to play with.", "The Championship and Premier Division use your own real money. You can lose money, but never more than you put in."]],
      ["leagues", "Mini-leagues", ["A mini-league has a name, a six-letter code and up to 100 members. You can be in ten.", "Share the code and anyone can join with it.", "Your club’s league is everyone who picked the same football club.", "Both rank by division first, then by place in the current league table."]],
      ["followers", "Followers", ["Anyone can put money behind a manager’s squad. It stays in their own vault, never the manager’s.", "The manager earns a cut of new profit only: 5% in Division 2, 10% in the Championship, 20% in the Premier Division.", "Example: $100 behind a squad ends the season at $103.52. In the Championship the manager gets $0.35.", "Followers can leave whenever they like, and choose a floor that sells for them."]],
    ] as [string, string, string[]][],
  },
  proof: { title: "Proof", players: "Managers", vaults: "Vaults", trades: "Trades", gameweek: "Gameweek", one: "One price source was down", vaultCode: "Vault code", feeds: "Where prices come from", router: "Where real-money squads will trade", lead: "Everything the game does is a public transaction. Here’s where to check.", contracts: "Contracts", latest: "Latest trades", scored: "Scored gameweeks", passes: "Passes", passNote: "The two halves of the game can’t read each other, so our pass service signs each move between them. It’s the one step you have to trust us on, so every pass is listed with the result behind it.", noPasses: "No passes yet.", replayed: "What’s replayed", replayNote: "Only the season replay uses past prices. Every other number comes from live prices.", upper: "The Championship and Premier Division contracts aren’t up yet." , copied: "How prices arrive", copiedNote: "Our service copies the eight live prices every five minutes and at each deadline, with the ledger they came from. Two sources have to agree before anything trades.", house: "House squads fill empty seats. Their squads are fixed, public and always tagged." },
  settings: { title: "Settings", club: "Club", alerts: "Alerts", backup: "Backup sign-in", backupLead: "If you lose this passkey, you lose this account.", addBackup: "Add a backup", backupDone: "Backup added. Either passkey opens your account.", theme: "Light or dark", light: "Light", dark: "Dark", auto: "Match my device", vault: "Vault version", update: "Update my vault", old: "There’s a newer vault. Update yours, or your squad can’t trade.", latest: "You’re on the latest", out: "Sign out", noAlerts: "This browser can’t show alerts.", alertsOn: "Turn on alerts", save: "Save" },
  alerts: { deadline: "One hour before a deadline", result: "Gameweek results", move: "Going up or down", offer: "Championship offers", approve: "New squads to copy", floor: "A followed squad was sold" } as Record<string, string>,
  menu: { choose: "Choose", find: "Search", nothing: "Nothing matches that" },
  /** What the progress ring says while an action works, and once it's done. */
  progress: {
    squad: ["Locking your squad", "Squad locked"], put: ["Funding your squad", "Squad funded"], withdraw: ["Withdrawing", "Withdrawn"], take: ["Sending your assets", "Assets sent"],
    sell: ["Putting your squad up for sale", "Up for sale"], sellsome: ["Putting part of your squad up for sale", "Up for sale"], mini: ["Saving your mini-league", "You’re in"], starts: ["Changing the start", "Start changed"], replay: ["Saving your replay", "Replay saved"],
    rename: ["Renaming", "Renamed"], remove: ["Removing", "Removed"], offer: ["Sending your answer", "Answer sent"], leave: ["Leaving", "You’ve left"], join: ["Opening your vault", "Vault open"],
    follow: ["Backing this squad", "You’re behind this squad"], code: ["Making a new code", "New code ready"], club: ["Changing your club", "Club changed"], claim: ["Claiming", "Claimed"],
    accept: ["Saving", "Saved"], update: ["Updating your vault", "Vault updated"],
  } as Record<string, [string, string]>,
  progressFailed: "That didn’t go through", progressDone: "Done",
  states: { working: "Please wait", offline: "You’re offline. This is from", reset: "We’re restoring the league. Your division, points and badges are safe.", paused: "Trading is paused. You can still withdraw.", wrong: "That didn’t load. Try again.", retry: "Try again", close: "Close", cancel: "Cancel", save: "Save", signFirst: "Sign in first", busy: "The league is busy right now. Your squad is saved on this phone." },
};

/** What each contract error means to the person who hit it. */
export const ERRORS: Record<number, string> = {
  1: "This gameweek has locked. Your squad counts for the next one.",
  2: "That squad breaks a rule.",
  3: "This costs 4 points for each extra transfer.",
  4: "You’ve played this chip this season.",
  5: "Prices are catching up. Try again in a few minutes.",
  6: "Two price sources disagree on this asset, so trading it is paused.",
  7: "Part of this will be bought in the next trading window.",
  8: "The smallest amount is $10.",
  9: "This would go past the limit for the first season.",
  10: "This squad is full until the manager adds more of their own.",
  11: "Only the owner can withdraw.",
  12: "This promotion has already been used.",
  13: "Real money isn’t open where you are. Divisions 4, 3 and 2 are.",
  14: "Trading is paused. You can still withdraw.",
  20: "We couldn’t find that.",
  21: "That’s already done.",
  22: "It’s too early for that. Try again a little later.",
  23: "Somebody has that name.",
  24: "Use 3 to 16 letters or numbers.",
  27: "That trade would have cost too much, so nothing moved.",
  28: "You can’t follow yourself.",
  29: "Approve this week’s squad first.",
  30: "That league is full.",
  32: "Something in that request wasn’t right. Check the amount and try again.",
};

export function explain(e: unknown): string {
  const code = (e as { code?: number | string | null })?.code;
  if (typeof code === "number" && ERRORS[code]) return ERRORS[code];
  const text = e instanceof Error ? e.message : "";
  if (/not allowed|abort|cancel|denied|rejected/i.test(text)) return "Nothing was approved, so nothing changed.";
  if (/busy/i.test(text)) return copy.states.busy;
  if (/balance is not sufficient|insufficient/i.test(text)) return "There isn’t enough cash for that.";
  if (/failed to fetch|network|service/i.test(text)) return "We couldn’t reach the league. Check your connection and try again.";
  return /^[A-Z].{8,120}\.$/.test(text) ? text : "That didn’t go through. Nothing was changed.";
}
