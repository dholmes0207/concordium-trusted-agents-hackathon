//! Integration tests: the bond contract against a stand-in Agent Registry.
//! Build both modules first: `sh build.sh` in contracts/ (writes contracts/dist/*.wasm.v1).
use concordium_cis2::TokenIdU64;
use concordium_smart_contract_testing::*;
use concordium_std::{Deserial, HashSha2256, Serial};
use mgate_bond::*;

const ADMIN: AccountAddress = AccountAddress([0; 32]);
const PROVIDER: AccountAddress = AccountAddress([1; 32]);
const CUSTOMER: AccountAddress = AccountAddress([2; 32]);
const CUSTOMER_C: AccountAddress = AccountAddress([3; 32]);
const STRANGER: AccountAddress = AccountAddress([4; 32]);
const AGENT: TokenIdU64 = TokenIdU64(1505);
const OTHER_AGENT: TokenIdU64 = TokenIdU64(1558);
const GRACE_S: u64 = 3600;
const DAY_MS: u64 = 24 * 3600 * 1000;
const ENERGY: Energy = Energy { energy: 100_000 };

fn wo(n: u8) -> HashSha2256 { HashSha2256([n; 32]) }
fn act(n: u8) -> HashSha2256 { HashSha2256([0x80 | n; 32]) }

struct T { chain: Chain, bond: ContractAddress }

fn setup() -> T {
    let mut chain = Chain::new_with_time(Timestamp::from_timestamp_millis(1_800_000_000_000));
    for a in [ADMIN, PROVIDER, CUSTOMER, CUSTOMER_C, STRANGER] {
        chain.create_account(Account::new(a, Amount::from_ccd(10_000)));
    }
    let reg_mod = chain.module_deploy_v1(Signer::with_one_key(), ADMIN, module_load_v1("../dist/mock_registry.wasm.v1").unwrap()).unwrap();
    let owners: Vec<(TokenIdU64, AccountAddress)> = vec![(AGENT, PROVIDER)];
    let reg = chain.contract_init(Signer::with_one_key(), ADMIN, ENERGY, InitContractPayload {
        amount: Amount::zero(), mod_ref: reg_mod.module_reference,
        init_name: OwnedContractName::new_unchecked("init_mock_registry".into()), param: OwnedParameter::from_serial(&owners).unwrap(),
    }).unwrap().contract_address;
    let bond_mod = chain.module_deploy_v1(Signer::with_one_key(), ADMIN, module_load_v1("../dist/mgate_bond.wasm.v1").unwrap()).unwrap();
    let bond = chain.contract_init(Signer::with_one_key(), ADMIN, ENERGY, InitContractPayload {
        amount: Amount::zero(), mod_ref: bond_mod.module_reference,
        init_name: OwnedContractName::new_unchecked("init_mgate_bond".into()),
        param: OwnedParameter::from_serial(&InitParams { registry: reg, grace_seconds: GRACE_S }).unwrap(),
    }).unwrap().contract_address;
    T { chain, bond }
}

impl T {
    fn call<P: Serial>(&mut self, who: AccountAddress, name: &str, amount: Amount, p: &P) -> Result<ContractInvokeSuccess, ContractInvokeError> {
        self.chain.contract_update(Signer::with_one_key(), who, Address::Account(who), ENERGY, UpdateContractPayload {
            amount, address: self.bond, receive_name: OwnedReceiveName::new_unchecked(format!("mgate_bond.{name}")),
            message: OwnedParameter::from_serial(p).unwrap(),
        })
    }
    fn view<P: Serial, R: Deserial>(&self, name: &str, p: &P) -> R {
        self.chain.contract_invoke(ADMIN, Address::Account(ADMIN), ENERGY, UpdateContractPayload {
            amount: Amount::zero(), address: self.bond, receive_name: OwnedReceiveName::new_unchecked(format!("mgate_bond.{name}")),
            message: OwnedParameter::from_serial(p).unwrap(),
        }).unwrap().parse_return_value().unwrap()
    }
    fn post(&mut self, who: AccountAddress, customer: AccountAddress, agent: TokenIdU64, w: u8, ccd: u64, slash_micro: u64) -> Result<u64, Error> {
        let expires_at = Timestamp::from_timestamp_millis(self.chain.block_time().timestamp_millis() + DAY_MS);
        let p = PostParams { customer, agent, work_order: wo(w), expires_at, slash_per_failure: Amount::from_micro_ccd(slash_micro) };
        match self.call(who, "post", Amount::from_ccd(ccd), &p) {
            Ok(r) => Ok(r.parse_return_value().unwrap()),
            Err(e) => Err(e.parse_return_value().unwrap()),
        }
    }
    fn outcome(&mut self, who: AccountAddress, bond_id: u64, a: u8, healthy: bool) -> Result<Amount, Error> {
        let p = OutcomeParams { bond_id, action: act(a), healthy, evidence: HashSha2256([7; 32]) };
        match self.call(who, "record_outcome", Amount::zero(), &p) {
            Ok(r) => Ok(r.parse_return_value().unwrap()),
            Err(e) => Err(e.parse_return_value().unwrap()),
        }
    }
    fn release(&mut self, who: AccountAddress, id: u64) -> Result<Amount, Error> {
        match self.call(who, "release", Amount::zero(), &id) {
            Ok(r) => Ok(r.parse_return_value().unwrap()),
            Err(e) => Err(e.parse_return_value().unwrap()),
        }
    }
    fn balance(&self, a: AccountAddress) -> Amount { self.chain.account_balance_available(a).unwrap() }
    fn bond(&self, id: u64) -> Bond { self.view::<u64, Option<Bond>>("view_bond", &id).unwrap() }
}

#[test]
fn only_the_agents_owner_can_post_and_terms_are_checked() {
    let mut t = setup();
    assert_eq!(t.post(STRANGER, CUSTOMER, AGENT, 1, 5, 500_000), Err(Error::NotAgentOwner));
    assert_eq!(t.post(PROVIDER, CUSTOMER, OTHER_AGENT, 1, 5, 500_000), Err(Error::NotAgentOwner));
    assert_eq!(t.post(PROVIDER, CUSTOMER, AGENT, 1, 5, 0), Err(Error::BadSlash));
    assert_eq!(t.post(PROVIDER, CUSTOMER, AGENT, 1, 5, 6_000_000), Err(Error::BadSlash));
    assert_eq!(t.post(PROVIDER, CUSTOMER, AGENT, 1, 0, 1), Err(Error::NoAmount));
    let id = t.post(PROVIDER, CUSTOMER, AGENT, 1, 5, 500_000).unwrap();
    assert_eq!(id, 0);
    let b = t.bond(0);
    assert_eq!((b.provider, b.customer, b.remaining, b.status), (PROVIDER, CUSTOMER, Amount::from_ccd(5), BondStatus::Active));
    let found: Option<BondView> = t.view("find", &FindParams { customer: CUSTOMER, agent: AGENT, work_order: wo(1) });
    assert_eq!(found.unwrap().id, 0);
    let none: Option<BondView> = t.view("find", &FindParams { customer: CUSTOMER_C, agent: AGENT, work_order: wo(1) });
    assert!(none.is_none());
}

#[test]
fn a_failed_action_pays_the_customer_from_the_bond_and_a_healthy_one_does_not() {
    let mut t = setup();
    let id = t.post(PROVIDER, CUSTOMER, AGENT, 1, 5, 500_000).unwrap();
    let before = t.balance(CUSTOMER);
    assert_eq!(t.outcome(CUSTOMER, id, 1, true), Ok(Amount::zero()));
    let fee_only = t.balance(CUSTOMER);
    assert!(fee_only < before);
    assert_eq!(t.outcome(CUSTOMER, id, 2, false), Ok(Amount::from_micro_ccd(500_000)));
    let after = t.balance(CUSTOMER);
    // received 0.5 CCD minus the transaction fee
    assert!(after > fee_only && after < fee_only + Amount::from_micro_ccd(500_000));
    let b = t.bond(id);
    assert_eq!((b.actions, b.healthy, b.failed, b.remaining), (2, 1, 1, Amount::from_micro_ccd(4_500_000)));
}

#[test]
fn only_the_named_customer_records_and_each_action_counts_once() {
    let mut t = setup();
    let id = t.post(PROVIDER, CUSTOMER, AGENT, 1, 5, 500_000).unwrap();
    assert_eq!(t.outcome(STRANGER, id, 1, false), Err(Error::NotCustomer));
    assert_eq!(t.outcome(PROVIDER, id, 1, true), Err(Error::NotCustomer));
    assert_eq!(t.outcome(CUSTOMER, id, 1, false), Ok(Amount::from_micro_ccd(500_000)));
    assert_eq!(t.outcome(CUSTOMER, id, 1, false), Err(Error::AlreadyRecorded));
    assert_eq!(t.outcome(CUSTOMER, 99, 3, false), Err(Error::UnknownBond));
}

#[test]
fn slashing_never_takes_more_than_is_left() {
    let mut t = setup();
    let id = t.post(PROVIDER, CUSTOMER, AGENT, 1, 1, 400_000).unwrap();
    assert_eq!(t.outcome(CUSTOMER, id, 1, false), Ok(Amount::from_micro_ccd(400_000)));
    assert_eq!(t.outcome(CUSTOMER, id, 2, false), Ok(Amount::from_micro_ccd(400_000)));
    assert_eq!(t.outcome(CUSTOMER, id, 3, false), Ok(Amount::from_micro_ccd(200_000)));
    assert_eq!(t.outcome(CUSTOMER, id, 4, false), Ok(Amount::zero()));
    assert_eq!(t.bond(id).remaining, Amount::zero());
}

#[test]
fn the_customer_cannot_keep_the_bond_the_rest_goes_back_to_the_provider() {
    let mut t = setup();
    let id = t.post(PROVIDER, CUSTOMER, AGENT, 1, 5, 500_000).unwrap();
    t.outcome(CUSTOMER, id, 1, false).unwrap();
    // before expiry only the customer may release
    assert_eq!(t.release(STRANGER, id), Err(Error::TooEarly));
    assert_eq!(t.release(PROVIDER, id), Err(Error::TooEarly));
    // still inside the grace period after expiry
    t.chain.tick_block_time(Duration::from_millis(DAY_MS + 1000)).unwrap();
    assert_eq!(t.release(STRANGER, id), Err(Error::TooEarly));
    assert!(t.outcome(CUSTOMER, id, 2, true).is_ok());
    // after the grace period anyone can release, and recording is closed
    t.chain.tick_block_time(Duration::from_seconds(GRACE_S)).unwrap();
    assert_eq!(t.outcome(CUSTOMER, id, 3, false), Err(Error::TooLate));
    let before = t.balance(PROVIDER);
    assert_eq!(t.release(STRANGER, id), Ok(Amount::from_micro_ccd(4_500_000)));
    assert_eq!(t.balance(PROVIDER), before + Amount::from_micro_ccd(4_500_000));
    assert_eq!(t.bond(id).status, BondStatus::Released);
    assert_eq!(t.release(STRANGER, id), Err(Error::NotActive));
    assert_eq!(t.outcome(CUSTOMER, id, 4, false), Err(Error::NotActive));
}

#[test]
fn the_customer_can_release_early() {
    let mut t = setup();
    let id = t.post(PROVIDER, CUSTOMER, AGENT, 1, 5, 500_000).unwrap();
    let before = t.balance(PROVIDER);
    assert_eq!(t.release(CUSTOMER, id), Ok(Amount::from_ccd(5)));
    assert_eq!(t.balance(PROVIDER), before + Amount::from_ccd(5));
}

#[test]
fn the_agents_record_adds_up_across_customers() {
    let mut t = setup();
    let b1 = t.post(PROVIDER, CUSTOMER, AGENT, 1, 5, 500_000).unwrap();
    let b2 = t.post(PROVIDER, CUSTOMER_C, AGENT, 2, 3, 1_000_000).unwrap();
    let b3 = t.post(PROVIDER, CUSTOMER, AGENT, 3, 2, 500_000).unwrap();
    t.outcome(CUSTOMER, b1, 1, true).unwrap();
    t.outcome(CUSTOMER, b1, 2, true).unwrap();
    t.outcome(CUSTOMER_C, b2, 1, false).unwrap();
    t.outcome(CUSTOMER, b3, 1, true).unwrap();
    let r: AgentRecord = t.view("view_agent", &AGENT);
    assert_eq!(r, AgentRecord {
        bonds: 3, customers: 2, actions: 4, healthy: 3, failed: 1,
        bonded: Amount::from_ccd(10), slashed: Amount::from_ccd(1),
    });
    let none: AgentRecord = t.view("view_agent", &OTHER_AGENT);
    assert_eq!(none, AgentRecord::default());
    let cfg: ConfigView = t.chain.contract_invoke(ADMIN, Address::Account(ADMIN), ENERGY, UpdateContractPayload {
        amount: Amount::zero(), address: t.bond, receive_name: OwnedReceiveName::new_unchecked("mgate_bond.view_config".into()),
        message: OwnedParameter::empty(),
    }).unwrap().parse_return_value().unwrap();
    assert_eq!((cfg.grace_seconds, cfg.bonds), (GRACE_S, 3));
}
