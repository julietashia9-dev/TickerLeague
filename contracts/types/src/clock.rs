use soroban_sdk::contracttype;

/// The shared calendar. Gameweeks are numbered from 0 at `base` and never restart.
/// Season 0 is pre-season; each later season is `weeks` gameweeks and one break week.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Clock {
    /// Deadline of gameweek 0, in seconds.
    pub base: u64,
    /// Length of a gameweek, in seconds.
    pub length: u64,
    /// Gameweeks in pre-season.
    pub preseason: u32,
    /// Gameweeks in a season.
    pub weeks: u32,
}

/// Where a gameweek sits in its season. `week` equal to the season length is the break.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Week {
    pub season: u32,
    pub week: u32,
    pub playing: bool,
}

impl Clock {
    pub fn deadline(&self, gameweek: u32) -> u64 {
        self.base + self.length * gameweek as u64
    }

    /// The gameweek whose deadline passed last, or None before the first.
    pub fn current(&self, now: u64) -> Option<u32> {
        now.checked_sub(self.base).map(|t| (t / self.length) as u32)
    }

    pub fn week(&self, gameweek: u32) -> Week {
        if gameweek < self.preseason {
            return Week {
                season: 0,
                week: gameweek,
                playing: true,
            };
        }
        let n = gameweek - self.preseason;
        let week = n % (self.weeks + 1);
        Week {
            season: 1 + n / (self.weeks + 1),
            week,
            playing: week < self.weeks,
        }
    }

    /// First gameweek of a season.
    pub fn first(&self, season: u32) -> u32 {
        if season == 0 {
            0
        } else {
            self.preseason + (season - 1) * (self.weeks + 1)
        }
    }

    /// Gameweeks played in a season.
    pub fn count(&self, season: u32) -> u32 {
        if season == 0 {
            self.preseason
        } else {
            self.weeks
        }
    }

    /// The next gameweek a squad can be sealed for.
    pub fn next(&self, now: u64) -> u32 {
        let next = self.current(now).map_or(0, |g| g + 1);
        if self.week(next).playing {
            next
        } else {
            next + 1
        }
    }
}

#[cfg(test)]
mod test {
    use super::*;

    const WEEK: u64 = 604_800;

    #[test]
    fn follows_the_published_calendar() {
        // Pre-season deadline Sunday 27 December 2026, 18:00 UTC.
        let base = 1_798_394_400;
        let c = Clock {
            base,
            length: WEEK,
            preseason: 1,
            weeks: 4,
        };
        assert_eq!(c.deadline(c.first(1)), 1_798_999_200); // 3 January 2027
        assert_eq!(c.deadline(c.first(2)), 1_802_023_200); // 7 February
        assert_eq!(c.deadline(c.first(3)), 1_805_047_200); // 14 March
        assert_eq!(
            c.week(5),
            Week {
                season: 1,
                week: 4,
                playing: false
            }
        );
        assert_eq!(
            c.week(6),
            Week {
                season: 2,
                week: 0,
                playing: true
            }
        );
    }

    #[test]
    fn next_skips_the_break() {
        let c = Clock {
            base: 100,
            length: 10,
            preseason: 1,
            weeks: 4,
        };
        assert_eq!(c.current(99), None);
        assert_eq!(c.next(99), 0);
        assert_eq!(c.next(100), 1);
        assert_eq!(c.next(149), 6); // gameweek 4 is live, 5 is the break
        assert_eq!(c.next(150), 6);
    }
}
