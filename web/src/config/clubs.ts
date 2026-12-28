/**
 * Every club ever offered. A club's number is its place in this list, plus one, and is stored on chain,
 * so only ever add to the end. Clubs that left the five leagues stay here for the managers who picked them.
 */
const NAMES = [
  "Arsenal", "Aston Villa", "Bournemouth", "Brentford", "Brighton", "Burnley", "Chelsea", "Crystal Palace", "Everton", "Fulham", "Leeds United", "Liverpool", "Manchester City", "Manchester United", "Newcastle United", "Nottingham Forest", "Sunderland", "Tottenham Hotspur", "West Ham United", "Wolves",
  "Alavés", "Athletic Club", "Atlético Madrid", "Barcelona", "Celta Vigo", "Elche", "Espanyol", "Getafe", "Girona", "Levante", "Mallorca", "Osasuna", "Rayo Vallecano", "Real Betis", "Real Madrid", "Real Oviedo", "Real Sociedad", "Sevilla", "Valencia", "Villarreal",
  "Augsburg", "Bayer Leverkusen", "Bayern Munich", "Borussia Dortmund", "Borussia Mönchengladbach", "Eintracht Frankfurt", "Freiburg", "Hamburg", "Heidenheim", "Hoffenheim", "Köln", "Mainz", "RB Leipzig", "St. Pauli", "Stuttgart", "Union Berlin", "Werder Bremen", "Wolfsburg",
  "Atalanta", "Bologna", "Cagliari", "Como", "Cremonese", "Fiorentina", "Genoa", "Inter", "Juventus", "Lazio", "Lecce", "Milan", "Napoli", "Parma", "Pisa", "Roma", "Sassuolo", "Torino", "Udinese", "Verona",
  "Angers", "Auxerre", "Brest", "Le Havre", "Lens", "Lille", "Lorient", "Lyon", "Marseille", "Metz", "Monaco", "Nantes", "Nice", "Paris FC", "Paris Saint-Germain", "Rennes", "Strasbourg", "Toulouse",
  "Coventry City", "Hull City", "Ipswich Town", "Deportivo", "Málaga", "Racing Santander", "Paderborn", "Elversberg", "Schalke 04", "Frosinone", "Monza", "Venezia", "Le Mans", "Troyes",
];

export const clubName = (id: number) => NAMES[id - 1] ?? null;
export const clubId = (name: string) => NAMES.indexOf(name) + 1;
export const crestOf = (id: number) => `/crests/${id}.webp`;
export const leagueLogo = (league: number) => `/crests/league-${league}.webp`;
export const leagueOf = (id: number) => LEAGUES.findIndex((l) => l.clubs.includes(id));

/** This season's five leagues. Crests and league logos are in public/crests, saved from ESPN by .local/tools/crests.py. */
export const LEAGUES: { name: string; clubs: number[] }[] = (
  [
    ["Premier League", ["Arsenal", "Aston Villa", "Bournemouth", "Brentford", "Brighton", "Chelsea", "Coventry City", "Crystal Palace", "Everton", "Fulham", "Hull City", "Ipswich Town", "Leeds United", "Liverpool", "Manchester City", "Manchester United", "Newcastle United", "Nottingham Forest", "Sunderland", "Tottenham Hotspur"]],
    ["La Liga", ["Alavés", "Athletic Club", "Atlético Madrid", "Barcelona", "Celta Vigo", "Deportivo", "Elche", "Espanyol", "Getafe", "Levante", "Málaga", "Osasuna", "Racing Santander", "Rayo Vallecano", "Real Betis", "Real Madrid", "Real Sociedad", "Sevilla", "Valencia", "Villarreal"]],
    ["Bundesliga", ["Augsburg", "Bayer Leverkusen", "Bayern Munich", "Borussia Dortmund", "Borussia Mönchengladbach", "Eintracht Frankfurt", "Elversberg", "Freiburg", "Hamburg", "Hoffenheim", "Köln", "Mainz", "Paderborn", "RB Leipzig", "Schalke 04", "Stuttgart", "Union Berlin", "Werder Bremen"]],
    ["Serie A", ["Atalanta", "Bologna", "Cagliari", "Como", "Fiorentina", "Frosinone", "Genoa", "Inter", "Juventus", "Lazio", "Lecce", "Milan", "Monza", "Napoli", "Parma", "Roma", "Sassuolo", "Torino", "Udinese", "Venezia"]],
    ["Ligue 1", ["Angers", "Auxerre", "Brest", "Le Havre", "Le Mans", "Lens", "Lille", "Lorient", "Lyon", "Marseille", "Monaco", "Nice", "Paris FC", "Paris Saint-Germain", "Rennes", "Strasbourg", "Toulouse", "Troyes"]],
  ] as const
).map(([name, clubs]) => ({ name, clubs: clubs.map((c) => clubId(c)) }));
