#![no_std]
use soroban_sdk::{contract, contractimpl, Env};

#[contract]
pub struct League;

#[contractimpl]
impl League {
    /// Contract interface version.
    pub fn version(_env: Env) -> u32 {
        1
    }
}

#[cfg(test)]
mod test {
    use super::*;

    #[test]
    fn reports_version() {
        let env = Env::default();
        let id = env.register(League, ());
        assert_eq!(LeagueClient::new(&env, &id).version(), 1);
    }
}
