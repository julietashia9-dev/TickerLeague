//! Mini-leagues on their own contract: making, joining, the owner's controls and the one-time import.
use minis::{MinisContract, MinisContractClient};
use soroban_sdk::{testutils::Address as _, vec, Address, Env, Error as SdkError, String};
use types::Error;

macro_rules! fails {
    ($call:expr, $e:expr) => {
        assert_eq!(
            SdkError::from($call.unwrap_err().unwrap()),
            SdkError::from($e)
        )
    };
}

fn world() -> (Env, Address, MinisContractClient<'static>) {
    let e = Env::default();
    e.mock_all_auths();
    let admin = Address::generate(&e);
    let id = e.register(MinisContract, (admin.clone(),));
    let c = MinisContractClient::new(&e, &id);
    (e, admin, c)
}
fn s(e: &Env, x: &str) -> String {
    String::from_str(e, x)
}

#[test]
fn make_join_and_leave() {
    let (e, _, c) = world();
    let (a, b) = (Address::generate(&e), Address::generate(&e));
    let code = c.create(&a, &s(&e, "Office league"), &3);
    let m = c.mini(&code).unwrap();
    assert_eq!(
        (m.owner.clone(), m.starts, m.members.clone()),
        (a.clone(), 3, vec![&e, a.clone()])
    );
    c.join(&b, &code);
    fails!(c.try_join(&b, &code), Error::AlreadyDone);
    assert_eq!(c.minis(&b), vec![&e, code.clone()]);
    c.leave(&b, &code);
    assert_eq!(c.minis(&b).len(), 0);
    fails!(c.try_leave(&b, &code), Error::NotFound);
    // The same name again is a different league with its own code.
    assert_ne!(c.create(&a, &s(&e, "Office league"), &0), code);
    fails!(c.try_create(&a, &s(&e, "ab"), &0), Error::BadName);
}

#[test]
fn ten_each_at_most() {
    let (e, _, c) = world();
    let a = Address::generate(&e);
    for i in 0..10 {
        c.create(&a, &s(&e, &std::format!("League {i}")), &0);
    }
    fails!(
        c.try_create(&a, &s(&e, "One too many"), &0),
        Error::LeagueFull
    );
}

#[test]
fn owner_renames_removes_and_moves_the_start() {
    let (e, _, c) = world();
    let (a, b, x) = (
        Address::generate(&e),
        Address::generate(&e),
        Address::generate(&e),
    );
    let code = c.create(&a, &s(&e, "Office league"), &0);
    c.join(&b, &code);
    // Only the owner can.
    fails!(c.try_rename(&b, &code, &s(&e, "Mine now")), Error::NotOwner);
    fails!(c.try_remove(&b, &code, &a), Error::NotOwner);
    fails!(c.try_set_start(&b, &code, &5), Error::NotOwner);
    c.rename(&a, &code, &s(&e, "Fourth floor"));
    fails!(c.try_rename(&a, &code, &s(&e, "x")), Error::BadName);
    c.set_start(&a, &code, &5);
    let m = c.mini(&code).unwrap();
    assert_eq!((m.name, m.starts), (s(&e, "Fourth floor"), 5));
    fails!(c.try_remove(&a, &code, &a), Error::SameOwner);
    fails!(c.try_remove(&a, &code, &x), Error::NotFound);
    c.remove(&a, &code, &b);
    assert_eq!(c.mini(&code).unwrap().members, vec![&e, a.clone()]);
    assert_eq!(c.minis(&b).len(), 0);
    // Removed, but free to come back with the code.
    c.join(&b, &code);
}

#[test]
fn a_new_code_shuts_the_old_one() {
    let (e, _, c) = world();
    let (a, b, late) = (
        Address::generate(&e),
        Address::generate(&e),
        Address::generate(&e),
    );
    let old = c.create(&a, &s(&e, "Office league"), &0);
    c.join(&b, &old);
    fails!(c.try_new_code(&b, &old), Error::NotOwner);
    let new = c.new_code(&a, &old);
    assert_ne!(new, old);
    assert!(c.mini(&old).is_none());
    fails!(c.try_join(&late, &old), Error::NotFound);
    // Members stay in, and their lists show the new code.
    let m = c.mini(&new).unwrap();
    assert_eq!((m.code.clone(), m.members.len()), (new.clone(), 2));
    assert_eq!(c.minis(&b), vec![&e, new.clone()]);
    c.join(&late, &new);
    // And again: each new code differs.
    let third = c.new_code(&a, &new);
    assert!(third != new && third != old);
    c.leave(&b, &third);
    assert_eq!(c.mini(&third).unwrap().members.len(), 2);
}

#[test]
fn import_once_then_sealed() {
    let (e, _, c) = world();
    let (a, b) = (Address::generate(&e), Address::generate(&e));
    let code = soroban_sdk::Symbol::new(&e, "WMCALL");
    c.import(
        &code,
        &s(&e, "Old league"),
        &a,
        &vec![&e, a.clone(), b.clone()],
    );
    let m = c.mini(&code).unwrap();
    assert_eq!((m.owner, m.members.len(), m.starts), (a.clone(), 2, 0));
    assert_eq!(c.minis(&b), vec![&e, code.clone()]);
    fails!(
        c.try_import(&code, &s(&e, "Again"), &a, &vec![&e]),
        Error::AlreadyDone
    );
    c.seal();
    let other = soroban_sdk::Symbol::new(&e, "QWERTY");
    fails!(
        c.try_import(&other, &s(&e, "Too late"), &a, &vec![&e]),
        Error::VersionLocked
    );
    // Imported leagues work like any other.
    let next = c.new_code(&a, &code);
    c.rename(&a, &next, &s(&e, "Renamed"));
}

#[test]
fn import_needs_the_admin() {
    let e = Env::default();
    let admin = Address::generate(&e);
    let id = e.register(MinisContract, (admin.clone(),));
    let c = MinisContractClient::new(&e, &id);
    let code = soroban_sdk::Symbol::new(&e, "WMCALL");
    assert!(c
        .try_import(
            &code,
            &s(&e, "Old league"),
            &Address::generate(&e),
            &vec![&e]
        )
        .is_err());
}
