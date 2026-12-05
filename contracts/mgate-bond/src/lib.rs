//! MandateGate performance bond.
//!
//! A provider whose AI agent works on a customer's infrastructure posts a bond in CCD for one work order,
//! the way a contractor posts a performance bond before working on a client's site.
//!
//! - `post`: the provider posts the bond. The contract asks the Concordium Agent Registry (CIS-8004) that the
//!   sender owns the agent token named in the bond, so only the agent's owner can bond it.
//! - `record_outcome`: only the customer named in the bond records how a privileged action turned out, with a
//!   hash of its evidence (the outcome record kept in the customer's audit log, which is anchored on chain).
//!   An unhealthy outcome pays `slash_per_failure` (or what is left) from the bond to the customer, at once.
//! - `release`: the customer can release the bond at any time; after the work order expires and the grace period
//!   has passed, anyone can. The rest always goes back to the provider: the customer cannot keep the bond.
//! - Every outcome is also counted per agent token, across all customers and bonds, so any future customer can
//!   read an agent's record from the chain before letting it in (`view_agent`).
#![no_std]

use concordium_cis2::{BalanceOfQuery, BalanceOfQueryParams, BalanceOfQueryResponse, TokenAmountU64, TokenIdU64};
use concordium_std::*;

/// Agent token id in the Agent Registry (8 bytes, little endian, as the registry stores it).
pub type AgentToken = TokenIdU64;

/// Longest work order a bond can cover.
const MAX_TERM_MILLIS: u64 = 90 * 24 * 60 * 60 * 1000;

#[derive(Serialize, SchemaType, Clone, Copy, PartialEq, Eq, Debug)]
pub enum BondStatus {
    Active,
    Released,
}

#[derive(Serialize, SchemaType, Clone, PartialEq, Eq, Debug)]
pub struct Bond {
    pub provider: AccountAddress,
    pub customer: AccountAddress,
    pub agent: AgentToken,
    pub work_order: HashSha2256,
    pub posted: Amount,
    pub remaining: Amount,
    pub slash_per_failure: Amount,
    pub posted_at: Timestamp,
    pub expires_at: Timestamp,
    pub actions: u32,
    pub healthy: u32,
    pub failed: u32,
    pub status: BondStatus,
}

/// An agent's record across every customer and bond.
#[derive(Serialize, SchemaType, Clone, PartialEq, Eq, Debug, Default)]
pub struct AgentRecord {
    pub bonds: u32,
    pub customers: u32,
    pub actions: u32,
    pub healthy: u32,
    pub failed: u32,
    pub bonded: Amount,
    pub slashed: Amount,
}

#[derive(Serial, DeserialWithState)]
#[concordium(state_parameter = "S")]
pub struct State<S = StateApi> {
    registry: ContractAddress,
    grace_millis: u64,
    next_id: u64,
    bonds: StateMap<u64, Bond, S>,
    /// (customer, agent, work order) -> latest bond id.
    by_order: StateMap<(AccountAddress, AgentToken, HashSha2256), u64, S>,
    records: StateMap<AgentToken, AgentRecord, S>,
    /// (bond id, action digest): an action counts once.
    seen: StateSet<(u64, HashSha2256), S>,
    /// (agent, customer) pairs, to count distinct customers.
    pairs: StateSet<(AgentToken, AccountAddress), S>,
}

#[derive(Serialize, SchemaType, Reject, PartialEq, Eq, Debug)]
pub enum Error {
    #[from(ParseError)]
    Parse,
    OnlyAccounts,
    NoAmount,
    BadSlash,
    BadExpiry,
    NotAgentOwner,
    RegistryCallFailed,
    UnknownBond,
    NotActive,
    NotCustomer,
    TooLate,
    AlreadyRecorded,
    TooEarly,
    TransferFailed,
    Overflow,
}

#[derive(Serialize, SchemaType)]
pub struct InitParams {
    pub registry: ContractAddress,
    pub grace_seconds: u64,
}

#[derive(Serialize, SchemaType)]
pub struct PostParams {
    pub customer: AccountAddress,
    pub agent: AgentToken,
    pub work_order: HashSha2256,
    pub expires_at: Timestamp,
    pub slash_per_failure: Amount,
}

#[derive(Serialize, SchemaType)]
pub struct OutcomeParams {
    pub bond_id: u64,
    /// The approval digest (or request hash) of the action.
    pub action: HashSha2256,
    pub healthy: bool,
    /// SHA-256 of the outcome record in the customer's audit log.
    pub evidence: HashSha2256,
}

#[derive(Serialize, SchemaType)]
pub struct FindParams {
    pub customer: AccountAddress,
    pub agent: AgentToken,
    pub work_order: HashSha2256,
}

#[derive(Serialize, SchemaType, PartialEq, Eq, Debug)]
pub struct BondView {
    pub id: u64,
    pub bond: Bond,
}

#[derive(Serialize, SchemaType, PartialEq, Eq, Debug)]
pub struct ConfigView {
    pub registry: ContractAddress,
    pub grace_seconds: u64,
    pub bonds: u64,
}

#[derive(Serialize, SchemaType, Debug)]
pub enum BondEvent {
    Posted { id: u64, provider: AccountAddress, customer: AccountAddress, agent: AgentToken, work_order: HashSha2256, amount: Amount, expires_at: Timestamp },
    Outcome { id: u64, agent: AgentToken, action: HashSha2256, healthy: bool, slashed: Amount, evidence: HashSha2256 },
    Released { id: u64, to: AccountAddress, amount: Amount },
}

#[init(contract = "mgate_bond", parameter = "InitParams", event = "BondEvent")]
fn init(ctx: &InitContext, state_builder: &mut StateBuilder) -> InitResult<State> {
    let p: InitParams = ctx.parameter_cursor().get()?;
    Ok(State {
        registry: p.registry,
        grace_millis: p.grace_seconds.saturating_mul(1000),
        next_id: 0,
        bonds: state_builder.new_map(),
        by_order: state_builder.new_map(),
        records: state_builder.new_map(),
        seen: state_builder.new_set(),
        pairs: state_builder.new_set(),
    })
}

fn sender_account(ctx: &ReceiveContext) -> Result<AccountAddress, Error> {
    match ctx.sender() {
        Address::Account(a) => Ok(a),
        Address::Contract(_) => Err(Error::OnlyAccounts),
    }
}

/// Asks the Agent Registry whether `owner` holds `agent` (CIS-2 style `balanceOf`).
fn owns_agent(host: &Host<State>, owner: AccountAddress, agent: AgentToken) -> Result<bool, Error> {
    let params = BalanceOfQueryParams { queries: vec![BalanceOfQuery { token_id: agent, address: Address::Account(owner) }] };
    let rv = host
        .invoke_contract_read_only(&host.state().registry, &params, EntrypointName::new_unchecked("balanceOf"), Amount::zero())
        .map_err(|_| Error::RegistryCallFailed)?;
    let mut rv = rv.ok_or(Error::RegistryCallFailed)?;
    let resp: BalanceOfQueryResponse<TokenAmountU64> = BalanceOfQueryResponse::deserial(&mut rv).map_err(|_| Error::RegistryCallFailed)?;
    Ok(resp.0.first().map(|a| a.0 >= 1).unwrap_or(false))
}

#[receive(contract = "mgate_bond", name = "post", parameter = "PostParams", return_value = "u64", error = "Error", mutable, payable, enable_logger)]
fn post(ctx: &ReceiveContext, host: &mut Host<State>, amount: Amount, logger: &mut Logger) -> Result<u64, Error> {
    let provider = sender_account(ctx)?;
    let p: PostParams = ctx.parameter_cursor().get()?;
    let now = ctx.metadata().slot_time();
    ensure!(amount.micro_ccd > 0, Error::NoAmount);
    ensure!(p.slash_per_failure.micro_ccd > 0 && p.slash_per_failure <= amount, Error::BadSlash);
    ensure!(p.expires_at > now && p.expires_at.timestamp_millis() <= now.timestamp_millis().saturating_add(MAX_TERM_MILLIS), Error::BadExpiry);
    ensure!(owns_agent(host, provider, p.agent)?, Error::NotAgentOwner);

    let state = host.state_mut();
    let id = state.next_id;
    state.next_id = id.checked_add(1).ok_or(Error::Overflow)?;
    let _ = state.bonds.insert(id, Bond {
        provider, customer: p.customer, agent: p.agent, work_order: p.work_order, posted: amount, remaining: amount,
        slash_per_failure: p.slash_per_failure, posted_at: now, expires_at: p.expires_at, actions: 0, healthy: 0, failed: 0,
        status: BondStatus::Active,
    });
    let _ = state.by_order.insert((p.customer, p.agent, p.work_order), id);
    let new_pair = state.pairs.insert((p.agent, p.customer));
    {
        let mut rec = state.records.entry(p.agent).or_insert_with(AgentRecord::default);
        rec.bonds = rec.bonds.saturating_add(1);
        if new_pair { rec.customers = rec.customers.saturating_add(1); }
        rec.bonded = Amount::from_micro_ccd(rec.bonded.micro_ccd.saturating_add(amount.micro_ccd));
    }
    logger.log(&BondEvent::Posted { id, provider, customer: p.customer, agent: p.agent, work_order: p.work_order, amount, expires_at: p.expires_at })
        .map_err(|_| Error::Overflow)?;
    Ok(id)
}

#[receive(contract = "mgate_bond", name = "record_outcome", parameter = "OutcomeParams", return_value = "Amount", error = "Error", mutable, enable_logger)]
fn record_outcome(ctx: &ReceiveContext, host: &mut Host<State>, logger: &mut Logger) -> Result<Amount, Error> {
    let sender = sender_account(ctx)?;
    let p: OutcomeParams = ctx.parameter_cursor().get()?;
    let now = ctx.metadata().slot_time();
    let state = host.state_mut();
    let grace = state.grace_millis;
    ensure!(state.seen.insert((p.bond_id, p.action)), Error::AlreadyRecorded);
    let (customer, agent, slashed) = {
        let mut bond = state.bonds.get_mut(&p.bond_id).ok_or(Error::UnknownBond)?;
        ensure!(bond.status == BondStatus::Active, Error::NotActive);
        ensure!(bond.customer == sender, Error::NotCustomer);
        ensure!(now.timestamp_millis() <= bond.expires_at.timestamp_millis().saturating_add(grace), Error::TooLate);
        bond.actions = bond.actions.saturating_add(1);
        let slashed = if p.healthy {
            bond.healthy = bond.healthy.saturating_add(1);
            Amount::zero()
        } else {
            bond.failed = bond.failed.saturating_add(1);
            let s = if bond.slash_per_failure < bond.remaining { bond.slash_per_failure } else { bond.remaining };
            bond.remaining = Amount::from_micro_ccd(bond.remaining.micro_ccd - s.micro_ccd);
            s
        };
        (bond.customer, bond.agent, slashed)
    };
    {
        let mut rec = state.records.entry(agent).or_insert_with(AgentRecord::default);
        rec.actions = rec.actions.saturating_add(1);
        if p.healthy { rec.healthy = rec.healthy.saturating_add(1); } else { rec.failed = rec.failed.saturating_add(1); }
        rec.slashed = Amount::from_micro_ccd(rec.slashed.micro_ccd.saturating_add(slashed.micro_ccd));
    }
    if slashed.micro_ccd > 0 {
        host.invoke_transfer(&customer, slashed).map_err(|_| Error::TransferFailed)?;
    }
    logger.log(&BondEvent::Outcome { id: p.bond_id, agent, action: p.action, healthy: p.healthy, slashed, evidence: p.evidence })
        .map_err(|_| Error::Overflow)?;
    Ok(slashed)
}

#[receive(contract = "mgate_bond", name = "release", parameter = "u64", return_value = "Amount", error = "Error", mutable, enable_logger)]
fn release(ctx: &ReceiveContext, host: &mut Host<State>, logger: &mut Logger) -> Result<Amount, Error> {
    let id: u64 = ctx.parameter_cursor().get()?;
    let now = ctx.metadata().slot_time();
    let state = host.state_mut();
    let grace = state.grace_millis;
    let (provider, amount) = {
        let mut bond = state.bonds.get_mut(&id).ok_or(Error::UnknownBond)?;
        ensure!(bond.status == BondStatus::Active, Error::NotActive);
        let by_customer = ctx.sender() == Address::Account(bond.customer);
        let past = now.timestamp_millis() > bond.expires_at.timestamp_millis().saturating_add(grace);
        ensure!(by_customer || past, Error::TooEarly);
        let amount = bond.remaining;
        bond.remaining = Amount::zero();
        bond.status = BondStatus::Released;
        (bond.provider, amount)
    };
    if amount.micro_ccd > 0 {
        host.invoke_transfer(&provider, amount).map_err(|_| Error::TransferFailed)?;
    }
    logger.log(&BondEvent::Released { id, to: provider, amount }).map_err(|_| Error::Overflow)?;
    Ok(amount)
}

#[receive(contract = "mgate_bond", name = "view_bond", parameter = "u64", return_value = "Option<Bond>", error = "Error")]
fn view_bond(ctx: &ReceiveContext, host: &Host<State>) -> Result<Option<Bond>, Error> {
    let id: u64 = ctx.parameter_cursor().get()?;
    Ok(host.state().bonds.get(&id).map(|b| b.clone()))
}

#[receive(contract = "mgate_bond", name = "find", parameter = "FindParams", return_value = "Option<BondView>", error = "Error")]
fn find(ctx: &ReceiveContext, host: &Host<State>) -> Result<Option<BondView>, Error> {
    let p: FindParams = ctx.parameter_cursor().get()?;
    let state = host.state();
    let Some(id) = state.by_order.get(&(p.customer, p.agent, p.work_order)).map(|x| *x) else { return Ok(None) };
    Ok(state.bonds.get(&id).map(|b| BondView { id, bond: b.clone() }))
}

#[receive(contract = "mgate_bond", name = "view_agent", parameter = "AgentToken", return_value = "AgentRecord", error = "Error")]
fn view_agent(ctx: &ReceiveContext, host: &Host<State>) -> Result<AgentRecord, Error> {
    let agent: AgentToken = ctx.parameter_cursor().get()?;
    Ok(host.state().records.get(&agent).map(|r| r.clone()).unwrap_or_default())
}

#[receive(contract = "mgate_bond", name = "view_config", return_value = "ConfigView", error = "Error")]
fn view_config(_ctx: &ReceiveContext, host: &Host<State>) -> Result<ConfigView, Error> {
    let s = host.state();
    Ok(ConfigView { registry: s.registry, grace_seconds: s.grace_millis / 1000, bonds: s.next_id })
}
